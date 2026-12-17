import "server-only";

import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { classifyReport, compareReports, type Comparison } from "@/lib/server/gemini";
import { decideMatch, scoreMatch, selectFusionCandidates, slaHours, type MatchEvidence } from "@/lib/algorithms";
import { extractImageMetadata, hammingDistance64, integrityReasons, perceptualHash } from "@/lib/server/integrity";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { submitReportSchema } from "@/lib/civicproof-types";
import { BodyTooLargeError, limitedFormData } from "@/lib/server/request-body";
import { requireSameOrigin, sessionClient } from "@/lib/server/officer";
import { evidenceScore } from "@/lib/evidence-score";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const storageBucket = "civicproof-evidence-private";
const maxImageBytes = 5 * 1024 * 1024;
const rateLimitWindowMs = 60_000;
const rateLimitCount = 8;
const rateLimits = new Map<string, { startedAt: number; count: number }>();

function reject(status: number, error: string) {
  return Response.json({ error }, { status });
}

function checkRateLimit(request: Request) {
  const rawIp = request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local";
  const key = createHash("sha256").update(rawIp).digest("hex");
  const now = Date.now();
  const current = rateLimits.get(key);
  if (!current || now - current.startedAt >= rateLimitWindowMs) {
    if (rateLimits.size > 10_000) {
      for (const [ip, entry] of rateLimits) if (now - entry.startedAt >= rateLimitWindowMs) rateLimits.delete(ip);
      if (rateLimits.size > 10_000) return false;
    }
    rateLimits.set(key, { startedAt: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= rateLimitCount;
}

function imageMimeFromBytes(bytes: Buffer) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

function containsExplicitHazard(note: string) {
  const text = note.toLocaleLowerCase();
  return [
    "open manhole", "uncovered manhole", "live wire", "exposed wire", "electric wire",
    "खुला मैनहोल", "खुले मैनहोल", "उघडा मॅनहोल", "उघड्या तारा", "जिवंत तार",
  ].some((phrase) => text.includes(phrase));
}

function semanticSimilarity(first: string, second: string) {
  const tokens = (value: string) => new Set(value.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const left = tokens(first);
  const right = tokens(second);
  if (left.size === 0 || right.size === 0) return 0;
  const intersection = [...left].filter((token) => right.has(token)).length;
  return intersection / (left.size + right.size - intersection);
}

async function existingReceipt(requestId: string, userId: string) {
  const admin = getSupabaseAdmin();
  const { data: report, error: reportError } = await admin.from("civicproof_reports")
    .select("id, ticket_id, inferred_category, inferred_severity, classifier_status, normalized_summary, classification_reason")
    .eq("request_id", requestId).eq("reporter_id", userId).maybeSingle();
  if (reportError) throw new Error("Could not check the report request.");
  if (!report) return null;
  const { data: ticket, error: ticketError } = await admin.from("civicproof_tickets")
    .select("id, category, severity, possible_critical").eq("id", report.ticket_id).single();
  if (ticketError || !ticket) throw new Error("Could not read the existing ticket.");
  return {
    reportId: report.id, ticketId: ticket.id, category: ticket.category, severity: ticket.severity,
    possibleCritical: ticket.possible_critical, classifierStatus: report.classifier_status,
    summary: report.normalized_summary, reason: report.classification_reason ?? "Report saved for review.",
    alreadyReported: true,
  };
}

export async function POST(request: Request) {
  let userId: string;
  try {
    requireSameOrigin(request);
    const { data: { user }, error } = await (await sessionClient()).auth.getUser();
    if (error || !user) return reject(401, "Sign in before uploading a report.");
    userId = user.id;
  } catch { return reject(403, "A valid signed-in, same-origin session is required."); }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxImageBytes + 64_000) return reject(413, "Image upload exceeds the 5 MB limit.");
  if (!checkRateLimit(request)) return reject(429, "Too many reports from this connection. Try again in a minute.");

  let form: FormData;
  try {
    form = await limitedFormData(request, maxImageBytes + 64_000);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return reject(413, "Image upload exceeds the 5 MB limit.");
    return reject(400, "The report form could not be read. Please retry.");
  }

  const input = submitReportSchema.safeParse({
    requestId: form.get("requestId"),
    latitude: form.get("latitude"),
    longitude: form.get("longitude"),
    accuracyM: form.get("accuracyM") === "" ? null : form.get("accuracyM"),
    locationSource: form.get("locationSource"),
    note: form.get("note"),
    locale: form.get("locale"),
    selectedCategory: form.get("selectedCategory") || null,
    consent: form.get("consent"),
  });
  if (!input.success) return reject(400, "Check the note, location, category and consent, then try again.");

  const image = form.get("image");
  if (!(image instanceof File) || image.size === 0) return reject(400, "Choose a photo of the issue.");
  if (image.size > maxImageBytes) return reject(413, "Image upload exceeds the 5 MB limit.");

  try {
    const previous = await existingReceipt(input.data.requestId, userId);
    if (previous) return Response.json(previous, { status: 200 });
  } catch {
    return reject(503, "The report service is unavailable. Please retry the same submission.");
  }

  const originalBytes = Buffer.from(await image.arrayBuffer());
  const detectedMime = imageMimeFromBytes(originalBytes);
  if (!detectedMime || detectedMime !== image.type) {
    return reject(400, "The file is not a supported JPEG, PNG or WebP image.");
  }

  let sanitizedForAi: Buffer;
  try {
    const metadata = await sharp(originalBytes, { failOn: "error", limitInputPixels: 20_000_000 }).metadata();
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > 20_000_000) {
      return reject(400, "The image dimensions are not supported.");
    }
    sanitizedForAi = await sharp(originalBytes, { failOn: "error", limitInputPixels: 20_000_000 })
      .rotate()
      .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer();
  } catch {
    return reject(400, "This image could not be decoded. Try a different photo.");
  }

  const note = input.data.note.trim();
  const submittedAt = new Date();
  const sha256 = createHash("sha256").update(originalBytes).digest("hex");
  let perceptualHashValue: string;
  let imageMetadata: ReturnType<typeof extractImageMetadata>;
  try {
    [perceptualHashValue, imageMetadata] = await Promise.all([
      perceptualHash(originalBytes),
      Promise.resolve(extractImageMetadata(originalBytes)),
    ]);
  } catch {
    return reject(400, "Evidence metadata could not be inspected. Try another supported photo.");
  }
  const aiStartedAt = Date.now();
  let classification = null;
  try {
    classification = await classifyReport(sanitizedForAi, note, input.data.locale, input.data.selectedCategory);
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? error.status : undefined;
    console.warn("CivicProof classifier unavailable; report will be queued for review.", status ?? "no status");
  }

  const inferred = classification?.category ?? "uncertain";
  const selectedHazard = input.data.selectedCategory === "open_manhole" || input.data.selectedCategory === "live_wire";
  const category = selectedHazard ? input.data.selectedCategory! : inferred !== "uncertain" ? inferred : input.data.selectedCategory ?? "uncertain";
  const noteHazard = containsExplicitHazard(note);
  const modelHazard = classification?.hazardIndicators.some((indicator) =>
    indicator === "open_manhole" || indicator === "live_wire",
  ) ?? false;
  const possibleCritical =
    selectedHazard || category === "open_manhole" || category === "live_wire" ||
    classification?.severity === "critical" || modelHazard || noteHazard;
  const severity = possibleCritical ? "critical" : classification?.severity ?? "uncertain";
  const classifierStatus = !classification
    ? "failed"
    : classification.category === "uncertain" || classification.severity === "uncertain" || classification.confidenceBand === "low" || classification.issueAlignment === "conflicts" || Boolean(input.data.selectedCategory && input.data.selectedCategory !== classification.category)
      ? "uncertain"
      : "complete";
  const reasonCodes = [
    ...(!classification ? ["AI_UNAVAILABLE_REVIEW"] : []),
    ...(possibleCritical ? ["POSSIBLE_CRITICAL_HAZARD"] : []),
    ...(input.data.locationSource === "manual" ? ["MANUAL_LOCATION"] : []),
    ...(classification && input.data.selectedCategory && input.data.selectedCategory !== classification.category ? ["CATEGORY_CONFLICT_REVIEW"] : []),
  ];
  const reason = !classification
    ? "AI analysis was unavailable. This report is saved for officer review."
    : classification.reasoning;
  const storageKey = `reports/${input.data.requestId}/${randomUUID()}.${detectedMime.split("/")[1]}`;

  let supabase: ReturnType<typeof getSupabaseAdmin> | null = null;
  let uploadedKey: string | null = null;
  try {
    supabase = getSupabaseAdmin();
    const admin = supabase;
    const { data: wardData, error: wardError } = await admin
      .from("civicproof_wards")
      .select("id")
      .eq("name", "Buildathon Demo Ward")
      .single();
    const ward = wardData;
    if (wardError || !ward) return reject(503, "The report service is not configured for a demo ward yet.");

    const { data: priorMedia, error: priorMediaError } = await admin
      .from("civicproof_media")
      .select("sha256, perceptual_hash")
      .order("created_at", { ascending: false })
      .limit(250);
    const integrityLookupFailed = Boolean(priorMediaError);
    const exactReuse = priorMedia?.some((item) => item.sha256 === sha256) ?? false;
    const hashDistances = (priorMedia ?? [])
      .map((item) => item.perceptual_hash)
      .filter((hash): hash is string => typeof hash === "string")
      .map((hash) => hammingDistance64(hash, perceptualHashValue));
    const nearestHashDistance = hashDistances.length ? Math.min(...hashDistances) : null;
    const flags = integrityReasons({
      reused: exactReuse,
      hashDistance: nearestHashDistance,
      metadata: imageMetadata,
      latitude: input.data.latitude,
      longitude: input.data.longitude,
      accuracyM: input.data.locationSource === "device" ? input.data.accuracyM : null,
      submittedAt,
    });
    if (integrityLookupFailed) flags.push({ code: "INTEGRITY_LOOKUP_UNAVAILABLE", strength: "review", details: { interpretation: "prior evidence comparisons could not be completed" } });
    const photoScore = evidenceScore({
      alignment: classification?.issueAlignment ?? "uncertain",
      flags: flags.map(flag => flag.code),
      deviceLocation: input.data.locationSource === "device",
    });
    reasonCodes.push(`EVIDENCE_SCORE:${photoScore.score}`, `ISSUE_ALIGNMENT:${classification?.issueAlignment ?? "uncertain"}`);

    const latitudeMargin = 50 / 111_195;
    const longitudeMargin = latitudeMargin / Math.max(0.00001, Math.cos(input.data.latitude * Math.PI / 180));
    let candidateQuery = admin
      .from("civicproof_tickets")
      .select("id, category, latitude, longitude, status, created_at, version")
      .eq("ward_id", ward.id)
      .eq("category", category)
      .in("status", ["open", "acknowledged", "in_progress"])
      .gte("latitude", Math.max(-90, input.data.latitude - latitudeMargin))
      .lte("latitude", Math.min(90, input.data.latitude + latitudeMargin))
      .order("created_at", { ascending: false })
      .limit(100);
    if (input.data.longitude - longitudeMargin >= -180 && input.data.longitude + longitudeMargin <= 180) {
      candidateQuery = candidateQuery.gte("longitude", input.data.longitude - longitudeMargin).lte("longitude", input.data.longitude + longitudeMargin);
    }
    const { data: activeTickets, error: candidateError } = await candidateQuery;
    if (candidateError) reasonCodes.push("MATCH_LOOKUP_UNAVAILABLE");
    const viableCandidates = candidateError ? [] : selectFusionCandidates((activeTickets ?? []).map((ticket) => ({
      id: ticket.id,
      category: ticket.category,
      latitude: ticket.latitude,
      longitude: ticket.longitude,
      status: ticket.status,
      createdAt: ticket.created_at,
      version: ticket.version,
    })), { category, latitude: input.data.latitude, longitude: input.data.longitude });
    const { data: candidateReports } = viableCandidates.length
      ? await admin.from("civicproof_reports").select("id, ticket_id, normalized_summary, visual_tags, location_source, accuracy_m")
        .in("ticket_id", viableCandidates.map(({ candidate }) => candidate.id))
        .order("created_at", { ascending: false }).limit(300)
      : { data: [] };
    const reuseFlag = flags.some((flag) => flag.code === "EXACT_REUSE" || flag.code === "NEAR_REUSE");
    let comparisons: Comparison[] = [];
    if (classification && classifierStatus === "complete" && viableCandidates.length && !reuseFlag && Date.now() - aiStartedAt < 9_000) {
      try {
        const candidateImages = await Promise.all(viableCandidates.map(async ({ candidate }) => {
          const report = candidateReports?.find((item) => item.ticket_id === candidate.id);
          if (!report) return null;
          const { data: media } = await admin.from("civicproof_media").select("storage_key")
            .eq("report_id", report.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
          if (!media) return null;
          const { data: blob } = await admin.storage.from(storageBucket).download(media.storage_key);
          if (!blob) return null;
          const image = await sharp(Buffer.from(await blob.arrayBuffer()), { failOn: "error", limitInputPixels: 20_000_000 })
            .rotate().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
          return { id: candidate.id, image, summary: report.normalized_summary ?? report.visual_tags.join(", ") };
        }));
        const availableImages = candidateImages.filter((item): item is NonNullable<typeof item> => item !== null);
        if (availableImages.length && Date.now() - aiStartedAt < 11_000) {
          comparisons = await compareReports(sanitizedForAi, classification.summary, availableImages, Math.min(6_000, 15_000 - (Date.now() - aiStartedAt)));
        }
      } catch {
        console.warn("CivicProof candidate comparison unavailable; retaining independent review tickets.");
      }
    }
    const evidenceCandidates = viableCandidates.map(({ candidate, distanceM }) => {
      const candidateReport = candidateReports?.find((report) => report.ticket_id === candidate.id);
      const candidateText = [candidateReport?.normalized_summary ?? "", ...(candidateReport?.visual_tags ?? [])].join(" ");
      const semantic = semanticSimilarity([note, classification?.summary ?? "", ...(classification?.sceneTags ?? [])].join(" "), candidateText);
      const comparison = comparisons.find((item) => item.candidateId === candidate.id);
      const evidence: MatchEvidence = {
        distanceM,
        visual: reuseFlag ? "uncertain" : comparison?.distinctObject || comparison?.visual === "different" ? "different"
          : comparison?.visual === "same" && comparison.sharedLandmark ? "same" : "uncertain",
        semanticSimilarity: semantic,
        categoryCompatible: category === candidate.category,
        locationUsable: classifierStatus === "complete" && input.data.locationSource === "device" && (input.data.accuracyM ?? Infinity) <= 30 &&
          candidateReport?.location_source === "device" && (candidateReport.accuracy_m ?? Infinity) <= 30,
        contradiction: !reuseFlag && Boolean(comparison?.distinctObject),
      };
      return { candidate, distanceM, semantic, evidence, comparison, score: scoreMatch(evidence) };
    });
    const candidateDecisions = evidenceCandidates.map((entry) => {
      const nextBest = evidenceCandidates.filter((other) => other.candidate.id !== entry.candidate.id).map((other) => other.score);
      const decision = decideMatch(entry.evidence, nextBest.length ? Math.max(...nextBest) : null);
      return { ...entry, ...decision };
    });
    reasonCodes.push(...flags.map((flag) => flag.code));
    reasonCodes.push(...candidateDecisions.filter((decision) => decision.decision !== "new_ticket")
      .map((decision) => `MATCH_REVIEW:${decision.candidate.id}`));

    const { error: uploadError } = await admin.storage.from(storageBucket).upload(storageKey, originalBytes, {
      contentType: detectedMime,
      upsert: false,
    });
    if (uploadError) return reject(503, "Photo storage is unavailable. Your report was not submitted; please retry.");
    uploadedKey = storageKey;

    const { data: created, error: createError } = await admin.rpc("civicproof_create_citizen_report", {
      p_reporter: userId,
      p_payload: {
        request_id: input.data.requestId, ward_id: ward.id, category, severity,
        possible_critical: possibleCritical, latitude: input.data.latitude, longitude: input.data.longitude,
        location_source: input.data.locationSource,
        accuracy_m: input.data.locationSource === "device" ? input.data.accuracyM : null,
        original_note: note, locale: input.data.locale, selected_category: input.data.selectedCategory,
        classifier_status: classifierStatus, confidence_band: classification?.confidenceBand ?? null,
        normalized_summary: classification?.summary ?? null, classification_reason: reason,
        reason_codes: reasonCodes, visual_tags: classification?.sceneTags ?? [],
        storage_key: storageKey, mime_type: detectedMime, byte_size: originalBytes.byteLength, sha256,
      },
    });

    if (createError || !created?.[0]) {
      await admin.storage.from(storageBucket).remove([storageKey]);
      console.error("CivicProof database create failed.", createError?.code ?? "no result");
      return reject(503, "The report could not be saved. Your form is still available; please retry.");
    }

    const receipt = created[0];
    if (receipt.already_reported) await admin.storage.from(storageBucket).remove([storageKey]);
    uploadedKey = null;
    if (receipt.already_reported) {
      const previous = await existingReceipt(input.data.requestId, userId);
      if (previous) return Response.json(previous, { status: 200 });
    }
    let effectiveTicketId = receipt.ticket_id;
    let linked = false;
    if (!receipt.already_reported) {
      const { data: createdTicket } = await admin.from("civicproof_tickets").select("created_at, sla_due_at, version")
        .eq("id", receipt.ticket_id).single();
      if (createdTicket) {
        const due = new Date(Date.parse(createdTicket.created_at) + slaHours(severity, possibleCritical) * 3_600_000).toISOString();
        if (Date.parse(due) < Date.parse(createdTicket.sla_due_at)) {
          await admin.from("civicproof_tickets").update({ sla_due_at: due }).eq("id", receipt.ticket_id).eq("version", createdTicket.version);
        }
      }
      const { error: mediaUpdateError } = await admin.from("civicproof_media").update({
        perceptual_hash: perceptualHashValue,
        exif_gps_latitude: imageMetadata.gpsLatitude,
        exif_gps_longitude: imageMetadata.gpsLongitude,
        exif_captured_at: imageMetadata.capturedAt,
      }).eq("report_id", receipt.report_id).eq("storage_key", storageKey);
      if (mediaUpdateError) console.warn("CivicProof evidence metadata save failed.", mediaUpdateError.code);
      const { error: auditError } = await admin.from("civicproof_ticket_events").insert({
        ticket_id: receipt.ticket_id,
        event_type: "evidence_analysis",
        reason: "Integrity signals and nearby candidate review recorded.",
        new_state: {
          reportId: receipt.report_id,
          flags,
          photoScore,
          candidates: candidateDecisions.map((decision) => ({
            ticketId: decision.candidate.id,
            distanceM: decision.distanceM,
            visual: decision.evidence.visual,
            semanticSimilarity: decision.semantic,
            score: decision.score,
            decision: decision.decision,
            reason: decision.reason,
            comparisonReason: decision.comparison?.reason ?? null,
          })),
        },
      });
      if (auditError) console.warn("CivicProof evidence audit could not be saved.", auditError.code);
      const best = candidateDecisions.find((decision) => decision.decision === "auto_link");
      if (best && best.candidate.version !== undefined) {
        const { data: linkedTicketId, error: linkError } = await admin.rpc("civicproof_link_report", {
          p_report_id: receipt.report_id,
          p_target_ticket_id: best.candidate.id,
          p_expected_version: best.candidate.version,
          p_score: best.score,
          p_reason: `${best.reason} ${best.comparison?.reason ?? ""}`.trim().slice(0, 400),
        });
        if (!linkError && linkedTicketId) {
          effectiveTicketId = linkedTicketId;
          linked = true;
        } else {
          console.warn("CivicProof could not link the report; the provisional ticket remains for review.", linkError?.code ?? "no result");
        }
      }
    }
    return Response.json({
      reportId: receipt.report_id,
      ticketId: effectiveTicketId,
      category,
      severity,
      possibleCritical,
      classifierStatus,
      summary: classification?.summary ?? null,
      reason,
      evidenceScore: photoScore,
      alreadyReported: receipt.already_reported,
      integrityStatus: flags.some((flag) => flag.strength !== "informational") ? "review" : "no_review_flags",
      matchDecision: linked ? "linked" : candidateDecisions.some((decision) => decision.decision !== "new_ticket") ? "review" : "new",
    }, { status: receipt.already_reported ? 200 : 201 });
  } catch (error) {
    if (uploadedKey && supabase) {
      await supabase.storage.from(storageBucket).remove([uploadedKey]).catch(() => undefined);
    }
    console.error("CivicProof report request failed.", error instanceof Error ? error.message : "unknown error");
    return reject(503, "The report service is unavailable. Your form is still available; please retry.");
  }
}
