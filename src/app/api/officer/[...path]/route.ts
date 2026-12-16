import { createHash } from "node:crypto";
import { z } from "zod";
import { errorResponse, HttpError, requireOfficer, requireSameOrigin, sessionClient } from "@/lib/server/officer";
import { addRepair, approveMedia, changeStatus, keepReport, mediaForTicket, officerDetail, officerQueue, reassignReport, reviewClassification, reviewFlag } from "@/lib/server/officer-actions";
import { categorySchema, severitySchema } from "@/lib/civicproof-types";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { BodyTooLargeError, limitedFormData, limitedJson } from "@/lib/server/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
const uuid = z.string().uuid();
const reason = z.string().trim().min(3).max(500);
const loginAttempts = new Map<string, { count: number; until: number }>();

function id(value: string | null | undefined) {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new HttpError(404, "Record not found.");
  return parsed.data;
}

async function json(request: Request) {
  try { return await limitedJson(request); }
  catch (error) { if (error instanceof BodyTooLargeError) throw new HttpError(413, "Request body is too large."); throw new HttpError(400, "Invalid request body."); }
}

function limitLogin(request: Request) {
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const key = createHash("sha256").update(ip).digest("hex");
  const now = Date.now();
  const current = loginAttempts.get(key);
  if (!current || current.until <= now) { loginAttempts.set(key, { count: 1, until: now + 60_000 }); return; }
  if (++current.count > 8) throw new HttpError(429, "Too many sign-in attempts. Try again in a minute.");
}

export async function GET(request: Request, context: Context) {
  try {
    const { path } = await context.params;
    if (path.length === 1 && path[0] === "session") {
      try { return Response.json({ authenticated: true, officer: await requireOfficer() }); }
      catch (error) { if (error instanceof HttpError && (error.status === 401 || error.status === 403)) return Response.json({ authenticated: false }); throw error; }
    }
    const officer = await requireOfficer();
    if (path.length === 1 && path[0] === "tickets") return Response.json({ tickets: await officerQueue(officer) });
    if (path.length === 2 && path[0] === "tickets") return Response.json(await officerDetail(id(path[1]), officer));
    if (path.length === 2 && path[0] === "media") {
      const ticketId = id(new URL(request.url).searchParams.get("ticketId"));
      const media = await mediaForTicket(ticketId, id(path[1]), officer);
      const { data, error } = await getSupabaseAdmin().storage.from("civicproof-evidence-private").download(media.storage_key);
      if (error || !data) throw new HttpError(404, "Photo not found.");
      return new Response(await data.arrayBuffer(), { headers: { "Content-Type": media.mime_type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    }
    throw new HttpError(404, "Endpoint not found.");
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const { path } = await context.params;
    if (path.length === 1 && path[0] === "login") {
      limitLogin(request);
      const parsed = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(256) }).safeParse(await json(request));
      if (!parsed.success) throw new HttpError(400, "Enter a valid email and password.");
      const client = await sessionClient();
      const { error } = await client.auth.signInWithPassword(parsed.data);
      if (error) throw new HttpError(401, "Email or password was not accepted.");
      try { return Response.json({ officer: await requireOfficer() }); }
      catch (error) { await client.auth.signOut(); throw error; }
    }
    if (path.length === 1 && path[0] === "logout") {
      await (await sessionClient()).auth.signOut();
      return Response.json({ ok: true });
    }
    const officer = await requireOfficer();
    if (path.length === 3 && path[0] === "tickets") {
      const ticketId = id(path[1]);
      if (path[2] === "status") {
        const parsed = z.object({ version: z.number().int().positive(), status: z.enum(["acknowledged", "in_progress", "resolved", "open"]), reason }).safeParse(await json(request));
        if (!parsed.success) throw new HttpError(400, "Check the status, version and reason.");
        await changeStatus(officer, ticketId, parsed.data.version, parsed.data.status, parsed.data.reason);
        return Response.json({ ok: true });
      }
      if (path[2] === "classification") {
        const parsed = z.object({ version: z.number().int().positive(), category: categorySchema, severity: severitySchema,
          possibleCritical: z.boolean(), dismissCritical: z.boolean().default(false), reason }).safeParse(await json(request));
        if (!parsed.success) throw new HttpError(400, "Check the classification and reason.");
        const input = parsed.data;
        await reviewClassification(officer, ticketId, input.version, input.category, input.severity, input.possibleCritical, input.reason, input.dismissCritical);
        return Response.json({ ok: true });
      }
      if (path[2] === "repair") {
        if (Number(request.headers.get("content-length") ?? 0) > 5 * 1024 * 1024 + 64_000) throw new HttpError(413, "Photo exceeds 5 MB.");
        let form: FormData;
        try { form = await limitedFormData(request, 5 * 1024 * 1024 + 64_000); }
        catch (error) { if (error instanceof BodyTooLargeError) throw new HttpError(413, "Photo exceeds 5 MB."); throw new HttpError(400, "Invalid photo form."); }
        const image = form.get("image");
        const note = form.get("note");
        if (!(image instanceof File) || typeof note !== "string") throw new HttpError(400, "Choose an after photo and enter a note.");
        await addRepair(officer, ticketId, image, note);
        return Response.json({ ok: true }, { status: 201 });
      }
      if (path[2] === "approve") {
        const parsed = z.object({ mediaId: uuid, reason }).safeParse(await json(request));
        if (!parsed.success) throw new HttpError(400, "Select a photo and provide an approval reason.");
        await approveMedia(officer, ticketId, parsed.data.mediaId, parsed.data.reason);
        return Response.json({ ok: true });
      }
    }
    if (path.length === 3 && path[0] === "reports" && path[2] === "review") {
      const reportId = id(path[1]);
      const parsed = z.discriminatedUnion("action", [
        z.object({ action: z.literal("keep"), reason }),
        z.object({ action: z.literal("reassign"), targetId: uuid, version: z.number().int().positive(), reason }),
        z.object({ action: z.literal("flag"), code: z.string().max(64), decision: z.enum(["dismissed", "confirmed_abuse"]), reason }),
      ]).safeParse(await json(request));
      if (!parsed.success) throw new HttpError(400, "Check the review action and reason.");
      const action = parsed.data;
      if (action.action === "keep") await keepReport(officer, reportId, action.reason);
      if (action.action === "reassign") await reassignReport(officer, reportId, action.targetId, action.version, action.reason);
      if (action.action === "flag") await reviewFlag(officer, reportId, action.code, action.decision, action.reason);
      return Response.json({ ok: true });
    }
    throw new HttpError(404, "Endpoint not found.");
  } catch (error) { return errorResponse(error); }
}
