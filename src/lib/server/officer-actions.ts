import "server-only";

import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { canTransition, priorityScore, slaHours, sortByPriority, type Severity } from "../algorithms";
import { appendEvent, HttpError, officerReport, officerTicket, type OfficerContext } from "./officer";
import { getSupabaseAdmin } from "./supabase-admin";
import { extractImageMetadata, perceptualHash } from "./integrity";
import { citizenTrust, reviewedOutcome } from "../evidence-score";

const bucket = "civicproof-evidence-private";
const missingRpc = (error: { code?: string } | null) => error?.code === "PGRST202" || error?.code === "42883";
const reasonValid = (reason: string) => reason.trim().length >= 3 && reason.trim().length <= 500;
function requireReason(reason: string) { if (!reasonValid(reason)) throw new HttpError(400, "Enter a reason between 3 and 500 characters."); }
function checkRpc(error: { code?: string } | null) {
  if (!error) return;
  if (error.code === "42501") throw new HttpError(403, "Officer access denied.");
  if (error.code === "40001") throw new HttpError(409, "The ticket changed or the action is not allowed. Refresh and retry.");
  if (error.code === "22023") throw new HttpError(400, "The action needs valid evidence and a reason.");
  if (error.code === "P0002") throw new HttpError(404, "The requested record was not found.");
  throw new HttpError(503, "The officer action could not be saved.");
}

function eventMediaId(event: { new_state: unknown }) {
  const state = event.new_state as { media_id?: unknown } | null;
  return typeof state?.media_id === "string" ? state.media_id : null;
}

export async function officerQueue(officer: OfficerContext) {
  const admin = getSupabaseAdmin();
  let query = admin.from("civicproof_tickets").select("id, ward_id, category, severity, possible_critical, latitude, longitude, status, sla_due_at, created_at, resolved_at, version")
    .neq("status", "closed").order("possible_critical", { ascending: false }).order("created_at", { ascending: false }).limit(300);
  if (officer.role !== "admin") query = query.eq("ward_id", officer.wardId!);
  const { data: tickets, error } = await query;
  if (error) throw new HttpError(503, "The officer queue could not be loaded.");
  const ids = (tickets ?? []).map((ticket) => ticket.id);
  const { data: reports, error: reportError } = ids.length ? await admin.from("civicproof_reports")
    .select("ticket_id, reason_codes, classifier_status, created_at").in("ticket_id", ids).limit(10000) : { data: [], error: null };
  if (reportError) throw new HttpError(503, "Report counts could not be loaded.");
  const { data: reviews } = ids.length ? await admin.from("civicproof_ticket_events").select("ticket_id, created_at")
    .in("ticket_id", ids).eq("event_type", "classification_reviewed").order("created_at", { ascending: false }).limit(1000) : { data: [] };
  const reviewedAt = new Map<string, number>();
  for (const event of reviews ?? []) if (!reviewedAt.has(event.ticket_id)) reviewedAt.set(event.ticket_id, Date.parse(event.created_at));
  const now = Date.now();
  const enriched = (tickets ?? []).map((ticket) => {
    const linked = (reports ?? []).filter((report) => report.ticket_id === ticket.id);
    const ageHours = Math.max(0, (now - Date.parse(ticket.created_at)) / 3_600_000);
    const duration = Math.max(1, Date.parse(ticket.sla_due_at) - Date.parse(ticket.created_at));
    const slaFractionElapsed = Math.max(0, (now - Date.parse(ticket.created_at)) / duration);
    const severity = (["critical", "high", "medium", "low", "uncertain"].includes(ticket.severity) ? ticket.severity : "uncertain") as Severity;
    const eligibleCount = linked.filter(report => reviewedOutcome(report.reason_codes) !== "confirmed").length;
    const priority = { id: ticket.id, possibleCritical: ticket.possible_critical, severity, reportCount: eligibleCount, ageHours, slaFractionElapsed, createdAt: ticket.created_at };
    return { ...ticket, ...priority, totalReportCount: linked.length, score: priorityScore(priority),
      needsReview: linked.some((report) =>
        (report.classifier_status !== "complete" && Date.parse(report.created_at) > (reviewedAt.get(ticket.id) ?? 0)) ||
        report.reason_codes.some((code) => {
          if (code.startsWith("MATCH_REVIEW:")) return true;
          return ["EXACT_REUSE", "NEAR_REUSE", "EXIF_GPS_MISMATCH", "EXIF_TIME_ODD", "INTEGRITY_LOOKUP_UNAVAILABLE"].includes(code) &&
            !report.reason_codes.some((marker) => marker.startsWith(`REVIEWED:${code}:`));
        })) };
  });
  const active = sortByPriority(enriched.filter((ticket) => ticket.status !== "resolved"));
  return [...active, ...enriched.filter((ticket) => ticket.status === "resolved")]
    .map(({ totalReportCount, ...ticket }) => ({ ...ticket, reportCount: totalReportCount }));
}

export async function officerDetail(id: string, officer: OfficerContext) {
  const ticket = await officerTicket(id, officer);
  const admin = getSupabaseAdmin();
  const [reportsResult, eventsResult] = await Promise.all([
    admin.from("civicproof_reports").select("id, reporter_id, original_note, locale, location_source, accuracy_m, submitted_latitude, submitted_longitude, selected_category, inferred_category, inferred_severity, classifier_status, normalized_summary, classification_reason, reason_codes, visual_tags, created_at").eq("ticket_id", id).order("created_at", { ascending: false }).limit(500),
    admin.from("civicproof_ticket_events").select("id, event_type, reason, new_state, previous_state, created_at").eq("ticket_id", id).order("created_at", { ascending: false }).limit(300),
  ]);
  if (reportsResult.error || eventsResult.error) throw new HttpError(503, "Ticket evidence could not be loaded.");
  const reports = reportsResult.data ?? [];
  const reporterIds = [...new Set(reports.map(report => report.reporter_id).filter((id): id is string => Boolean(id)))];
  const { data: history, error: historyError } = reporterIds.length
    ? await admin.from("civicproof_reports").select("reporter_id, reason_codes").in("reporter_id", reporterIds).limit(1000)
    : { data: [], error: null };
  const safeReports = reports.map(({ reporter_id, ...report }) => {
    const outcomes = (history ?? []).filter(item => item.reporter_id === reporter_id).map(item => reviewedOutcome(item.reason_codes));
    const confirmed = outcomes.filter(outcome => outcome === "confirmed").length;
    const dismissed = outcomes.filter(outcome => outcome === "dismissed").length;
    return { ...report, citizenTrust: reporter_id && !historyError && (history?.length ?? 0) < 1000 ? citizenTrust(confirmed, dismissed) : null };
  });
  const events = eventsResult.data ?? [];
  const repairIds = events.filter((event) => event.event_type === "repair_uploaded").map(eventMediaId).filter((id): id is string => Boolean(id));
  const [beforeResult, afterResult] = await Promise.all([
    reports.length ? admin.from("civicproof_media").select("id, report_id, public_approved, mime_type").in("report_id", reports.map((report) => report.id)).limit(500) : Promise.resolve({ data: [], error: null }),
    repairIds.length ? admin.from("civicproof_media").select("id, report_id, public_approved, mime_type").in("id", repairIds).limit(100) : Promise.resolve({ data: [], error: null }),
  ]);
  if (beforeResult.error || afterResult.error) throw new HttpError(503, "Ticket photos could not be loaded.");
  return { ticket: { id: ticket.id, category: ticket.category, severity: ticket.severity, possibleCritical: ticket.possible_critical,
    status: ticket.status, version: ticket.version, slaDueAt: ticket.sla_due_at, createdAt: ticket.created_at,
    latitude: ticket.latitude, longitude: ticket.longitude, resolvedAt: ticket.resolved_at },
    reports: safeReports, events, before: beforeResult.data ?? [], after: afterResult.data ?? [] };
}

export async function mediaForTicket(ticketId: string, mediaId: string, officer: OfficerContext) {
  await officerTicket(ticketId, officer);
  const admin = getSupabaseAdmin();
  const { data: media, error } = await admin.from("civicproof_media").select("*").eq("id", mediaId).maybeSingle();
  if (error || !media) throw new HttpError(404, "Photo not found.");
  if (media.report_id) {
    const { data: report } = await admin.from("civicproof_reports").select("ticket_id").eq("id", media.report_id).maybeSingle();
    if (report?.ticket_id !== ticketId) throw new HttpError(403, "Photo is outside this ticket.");
  } else {
    const { data: events } = await admin.from("civicproof_ticket_events").select("new_state").eq("ticket_id", ticketId).eq("event_type", "repair_uploaded").limit(100);
    if (!events?.some((event) => eventMediaId(event) === mediaId)) throw new HttpError(403, "Photo is outside this ticket.");
  }
  return media;
}

async function approvedEvidence(ticketId: string) {
  const admin = getSupabaseAdmin();
  const [reports, events] = await Promise.all([
    admin.from("civicproof_reports").select("id").eq("ticket_id", ticketId).limit(500),
    admin.from("civicproof_ticket_events").select("new_state").eq("ticket_id", ticketId).eq("event_type", "repair_uploaded").limit(100),
  ]);
  if (reports.error || events.error) throw new HttpError(503, "Evidence could not be checked.");
  const reportIds = (reports.data ?? []).map((report) => report.id);
  const repairIds = (events.data ?? []).map(eventMediaId).filter((id): id is string => Boolean(id));
  const [before, after] = await Promise.all([
    reportIds.length ? admin.from("civicproof_media").select("id").in("report_id", reportIds).eq("public_approved", true).limit(1) : Promise.resolve({ data: [], error: null }),
    repairIds.length ? admin.from("civicproof_media").select("id").in("id", repairIds).eq("public_approved", true).limit(1) : Promise.resolve({ data: [], error: null }),
  ]);
  if (before.error || after.error) throw new HttpError(503, "Evidence could not be checked.");
  return Boolean(before.data?.length && after.data?.length);
}

export async function changeStatus(officer: OfficerContext, id: string, version: number, status: string, reason: string) {
  requireReason(reason);
  const ticket = await officerTicket(id, officer);
  if (ticket.version !== version || !canTransition(ticket.status, status)) throw new HttpError(409, "The ticket changed or this transition is not allowed.");
  if (status === "resolved" && !(await approvedEvidence(id))) throw new HttpError(409, "Approve both before and after photos before resolving.");
  const admin = getSupabaseAdmin();
  const rpc = await admin.rpc("civicproof_officer_transition", { p_actor: officer.userId, p_ticket: id, p_version: version, p_status: status, p_reason: reason.trim() });
  if (!missingRpc(rpc.error)) { checkRpc(rpc.error); return; }
  // The applied base schema has no transition RPC. Journal intent before the conditional write.
  await appendEvent(id, officer.userId, "status_change_requested", reason.trim(), { status, version: version + 1 }, { status: ticket.status, version });
  const { data: changed, error } = await admin.from("civicproof_tickets").update({
    status, version: version + 1, updated_at: new Date().toISOString(),
    resolved_at: status === "resolved" ? new Date().toISOString() : status === "open" ? null : ticket.resolved_at,
  }).eq("id", id).eq("version", version).eq("status", ticket.status).select("id").maybeSingle();
  if (error || !changed) throw new HttpError(409, "The ticket changed. Refresh and retry.");
  try { await appendEvent(id, officer.userId, "status_changed", reason.trim(), { status, version: version + 1 }, { status: ticket.status, version }); }
  catch { console.warn("CivicProof status committed with its prior audit intent; final audit event needs review."); }
}

export async function reviewClassification(officer: OfficerContext, id: string, version: number, category: string, severity: Severity, possibleCritical: boolean, reason: string, dismissCritical: boolean) {
  requireReason(reason);
  const ticket = await officerTicket(id, officer);
  if (ticket.version !== version) throw new HttpError(409, "The ticket changed. Refresh and retry.");
  if ((category === "open_manhole" || category === "live_wire" || severity === "critical") && !possibleCritical) {
    throw new HttpError(400, "Life hazard categories and critical severity must retain the critical flag.");
  }
  if (ticket.possible_critical && !possibleCritical && !dismissCritical) throw new HttpError(400, "Explicitly confirm dismissal of the critical flag.");
  const due = new Date(Date.now() + slaHours(severity, possibleCritical) * 3_600_000).toISOString();
  const nextDue = Date.parse(due) < Date.parse(ticket.sla_due_at) ? due : ticket.sla_due_at;
  await appendEvent(id, officer.userId, "classification_review_requested", reason.trim(),
    { category, severity, possibleCritical, version: version + 1 },
    { category: ticket.category, severity: ticket.severity, possibleCritical: ticket.possible_critical, version });
  const { data: changed, error } = await getSupabaseAdmin().from("civicproof_tickets").update({
    category, severity, possible_critical: possibleCritical, sla_due_at: nextDue, version: version + 1, updated_at: new Date().toISOString(),
  }).eq("id", id).eq("version", version).select("id").maybeSingle();
  if (error || !changed) throw new HttpError(409, "The ticket changed. Refresh and retry.");
  try { await appendEvent(id, officer.userId, "classification_reviewed", reason.trim(), { category, severity, possibleCritical, version: version + 1 }); }
  catch { console.warn("CivicProof classification committed with its prior audit intent."); }
}

export async function addRepair(officer: OfficerContext, ticketId: string, image: File, note: string) {
  const ticket = await officerTicket(ticketId, officer);
  if (ticket.status !== "in_progress") throw new HttpError(409, "Move the ticket to in progress before adding an after photo.");
  if (note.length > 500) throw new HttpError(400, "Keep the repair note within 500 characters.");
  if (image.size < 1 || image.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
    throw new HttpError(400, "Choose a JPEG, PNG or WebP image up to 5 MB.");
  }
  const bytes = Buffer.from(await image.arrayBuffer());
  try {
    const metadata = await sharp(bytes, { failOn: "error", limitInputPixels: 20_000_000 }).metadata();
    const expected = image.type === "image/jpeg" ? "jpeg" : image.type.split("/")[1];
    if (metadata.format !== expected || !metadata.width || !metadata.height) throw new Error("Invalid image");
  } catch { throw new HttpError(400, "The after photo could not be decoded."); }
  const sha = createHash("sha256").update(bytes).digest("hex");
  const admin = getSupabaseAdmin();
  const { data: reports, error: reportsError } = await admin.from("civicproof_reports").select("id").eq("ticket_id", ticketId).limit(500);
  if (reportsError) throw new HttpError(503, "Before evidence could not be checked.");
  if (reports?.length) {
    const { data: same } = await admin.from("civicproof_media").select("id").in("report_id", reports.map((r) => r.id)).eq("sha256", sha).limit(1);
    if (same?.length) throw new HttpError(409, "The after photo is identical to a before photo. Add a new image.");
  }
  const hash = await perceptualHash(bytes);
  const metadata = extractImageMetadata(bytes);
  const key = `repairs/${ticketId}/${randomUUID()}.${image.type.split("/")[1]}`;
  const { error: uploadError } = await admin.storage.from(bucket).upload(key, bytes, { contentType: image.type, upsert: false });
  if (uploadError) throw new HttpError(503, "The after photo could not be stored.");
  const { data: media, error: mediaError } = await admin.from("civicproof_media").insert({
    report_id: null, storage_key: key, mime_type: image.type, byte_size: bytes.length, sha256: sha,
    perceptual_hash: hash, exif_gps_latitude: metadata.gpsLatitude, exif_gps_longitude: metadata.gpsLongitude,
    exif_captured_at: metadata.capturedAt,
  }).select("id").single();
  if (mediaError || !media) {
    await admin.storage.from(bucket).remove([key]);
    throw new HttpError(503, "The after photo record could not be saved.");
  }
  const rpc = await admin.rpc("civicproof_officer_add_repair", { p_actor: officer.userId, p_ticket: ticketId, p_media: media.id, p_note: note.trim() });
  try {
    if (!missingRpc(rpc.error)) { checkRpc(rpc.error); return; }
    await appendEvent(ticketId, officer.userId, "repair_upload_requested", "After photo attachment requested.", { media_id: media.id });
    const { data: changed, error } = await admin.from("civicproof_tickets").update({ version: ticket.version + 1, updated_at: new Date().toISOString() })
      .eq("id", ticketId).eq("version", ticket.version).eq("status", "in_progress").select("id").maybeSingle();
    if (error || !changed) throw new HttpError(409, "The ticket changed. Refresh and retry.");
    await appendEvent(ticketId, officer.userId, "repair_uploaded", note.trim() || "After photo attached", { media_id: media.id });
  } catch (error) {
    await admin.from("civicproof_media").delete().eq("id", media.id);
    await admin.storage.from(bucket).remove([key]);
    throw error;
  }
}

export async function approveMedia(officer: OfficerContext, ticketId: string, mediaId: string, reason: string) {
  requireReason(reason);
  const media = await mediaForTicket(ticketId, mediaId, officer);
  if (media.public_approved) throw new HttpError(409, "This photo is already approved.");
  const admin = getSupabaseAdmin();
  const { data: original, error: downloadError } = await admin.storage.from(bucket).download(media.storage_key);
  if (downloadError || !original) throw new HttpError(503, "The photo could not be read.");
  let derivative: Buffer;
  try {
    derivative = await sharp(Buffer.from(await original.arrayBuffer()), { failOn: "error", limitInputPixels: 20_000_000 })
      .rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  } catch { throw new HttpError(400, "The photo could not be prepared for publication."); }
  const key = `approved/${randomUUID()}.jpg`;
  const { error: uploadError } = await admin.storage.from(bucket).upload(key, derivative, { contentType: "image/jpeg", upsert: false });
  if (uploadError) throw new HttpError(503, "The approved copy could not be stored.");
  try {
    const rpc = await admin.rpc("civicproof_officer_approve_media", { p_actor: officer.userId, p_ticket: ticketId, p_media: mediaId, p_public_key: key, p_reason: reason.trim() });
    if (!missingRpc(rpc.error)) { checkRpc(rpc.error); return; }
    await appendEvent(ticketId, officer.userId, "media_approval_requested", reason.trim(), { media_id: mediaId });
    const { data: changed, error } = await admin.from("civicproof_media").update({ public_approved: true, public_storage_key: key })
      .eq("id", mediaId).eq("public_approved", false).select("id").maybeSingle();
    if (error || !changed) throw new HttpError(409, "The photo changed. Refresh and retry.");
    try { await appendEvent(ticketId, officer.userId, "media_approved", reason.trim(), { media_id: mediaId }); }
    catch { console.warn("CivicProof approval committed with its prior audit intent."); }
  } catch (error) {
    await admin.storage.from(bucket).remove([key]);
    throw error;
  }
}

export async function keepReport(officer: OfficerContext, reportId: string, reason: string) {
  requireReason(reason);
  const { report, ticket } = await officerReport(reportId, officer);
  const admin = getSupabaseAdmin();
  const rpc = await admin.rpc("civicproof_officer_keep_report", { p_actor: officer.userId, p_report: reportId, p_reason: reason.trim() });
  if (!missingRpc(rpc.error)) { checkRpc(rpc.error); return; }
  await appendEvent(ticket.id, officer.userId, "match_review_requested", reason.trim(), { report_id: reportId, decision: "keep_separate" });
  const { error } = await admin.from("civicproof_reports").update({ reason_codes: [
    ...report.reason_codes.filter((code) => !code.startsWith("MATCH_REVIEW:")), "MATCH_REVIEW_DISMISSED",
  ] }).eq("id", reportId).eq("ticket_id", ticket.id);
  if (error) throw new HttpError(409, "The report changed. Refresh and retry.");
  try { await appendEvent(ticket.id, officer.userId, "match_reviewed", reason.trim(), { report_id: reportId, decision: "keep_separate" }); }
  catch { console.warn("CivicProof review committed with its prior audit intent."); }
}

export async function reviewFlag(officer: OfficerContext, reportId: string, code: string, decision: string, reason: string) {
  requireReason(reason);
  const allowed = ["EXACT_REUSE", "NEAR_REUSE", "EXIF_GPS_MISMATCH", "EXIF_TIME_ODD", "INTEGRITY_LOOKUP_UNAVAILABLE"];
  const { report, ticket } = await officerReport(reportId, officer);
  if (!allowed.includes(code) || !report.reason_codes.includes(code) || !["dismissed", "confirmed_abuse"].includes(decision)) {
    throw new HttpError(400, "Choose an existing review flag and a valid decision.");
  }
  const admin = getSupabaseAdmin();
  const rpc = await admin.rpc("civicproof_officer_review_flag", { p_actor: officer.userId, p_report: reportId, p_code: code, p_decision: decision, p_reason: reason.trim() });
  if (!missingRpc(rpc.error)) { checkRpc(rpc.error); return; }
  await appendEvent(ticket.id, officer.userId, "flag_review_requested", reason.trim(), { report_id: reportId, code, decision });
  const marker = `REVIEWED:${code}:${decision}`;
  const { error } = await admin.from("civicproof_reports").update({ reason_codes: [...report.reason_codes.filter((item) => !item.startsWith(`REVIEWED:${code}:`)), marker] })
    .eq("id", reportId).eq("ticket_id", ticket.id);
  if (error) throw new HttpError(409, "The report changed. Refresh and retry.");
  try { await appendEvent(ticket.id, officer.userId, "flag_reviewed", reason.trim(), { report_id: reportId, code, decision }); }
  catch { console.warn("CivicProof flag review committed with its prior audit intent."); }
}

export async function reassignReport(officer: OfficerContext, reportId: string, targetId: string, version: number, reason: string) {
  requireReason(reason);
  const { report, ticket: source } = await officerReport(reportId, officer);
  const target = await officerTicket(targetId, officer);
  if (source.id === target.id || source.ward_id !== target.ward_id || source.version !== version) throw new HttpError(409, "The source or target changed.");
  const admin = getSupabaseAdmin();
  const rpc = await admin.rpc("civicproof_officer_reassign", { p_actor: officer.userId, p_report: reportId, p_target: targetId, p_version: version, p_reason: reason.trim() });
  if (!missingRpc(rpc.error)) { checkRpc(rpc.error); return; }
  if (["resolved", "closed"].includes(target.status)) {
    const { data: history } = await admin.from("civicproof_ticket_events").select("new_state").eq("ticket_id", targetId).eq("event_type", "report_reassigned").limit(100);
    const undo = history?.some((event) => {
      const state = event.new_state as { report_id?: string; target_ticket_id?: string } | null;
      return state?.report_id === reportId && state.target_ticket_id === source.id;
    });
    if (!undo) throw new HttpError(409, "The target is closed and is not the original ticket for this report.");
  }
  await appendEvent(source.id, officer.userId, "report_reassignment_requested", reason.trim(), { report_id: reportId, target_ticket_id: targetId });
  await appendEvent(targetId, officer.userId, "report_reassignment_requested", reason.trim(), { report_id: reportId, source_ticket_id: source.id });
  // Escalate the target before moving evidence so a partial failure cannot hide a hazard.
  const { data: targetChanged, error: targetError } = await admin.from("civicproof_tickets").update({
    possible_critical: source.possible_critical || target.possible_critical,
    severity: source.possible_critical || target.possible_critical ? "critical" : target.severity,
    sla_due_at: source.sla_due_at < target.sla_due_at ? source.sla_due_at : target.sla_due_at,
    status: target.status === "closed" ? "open" : target.status,
    resolved_at: target.status === "closed" ? null : target.resolved_at,
    version: target.version + 1, updated_at: new Date().toISOString(),
  }).eq("id", targetId).eq("version", target.version).select("id").maybeSingle();
  if (targetError || !targetChanged) throw new HttpError(409, "The target changed. Refresh and retry.");
  const { data: moved, error: moveError } = await admin.from("civicproof_reports").update({
    ticket_id: targetId, reason_codes: [...report.reason_codes, "OFFICER_REASSIGNED"],
  }).eq("id", reportId).eq("ticket_id", source.id).select("id").maybeSingle();
  if (moveError || !moved) throw new HttpError(409, "The report changed. Refresh and retry.");
  const { count, error: countError } = await admin.from("civicproof_reports").select("id", { count: "exact", head: true }).eq("ticket_id", source.id);
  if (!countError) {
    await admin.from("civicproof_tickets").update({
      ...(count === 0 ? { status: "closed" } : {}), version: source.version + 1, updated_at: new Date().toISOString(),
    }).eq("id", source.id).eq("version", source.version);
  }
  try {
    await appendEvent(source.id, officer.userId, "report_reassigned", reason.trim(), { report_id: reportId, target_ticket_id: targetId });
    await appendEvent(targetId, officer.userId, "report_linked", reason.trim(), { report_id: reportId, source_ticket_id: source.id });
  } catch { console.warn("CivicProof reassignment committed with its prior audit intent."); }
}
