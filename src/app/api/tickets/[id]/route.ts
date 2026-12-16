import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { errorResponse, HttpError } from "@/lib/server/officer";
import { publicTicket } from "@/lib/server/public-tickets";
import { z } from "zod";

export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, "Ticket not found.");
    const admin = getSupabaseAdmin();
    const { data: ticket, error } = await admin.from("civicproof_tickets")
      .select("id, category, severity, possible_critical, latitude, longitude, status, sla_due_at, created_at, resolved_at")
      .eq("id", id).neq("status", "closed").maybeSingle();
    if (error) throw new HttpError(503, "Ticket unavailable.");
    if (!ticket) throw new HttpError(404, "Ticket not found.");
    const { data: reports, error: reportError } = await admin.from("civicproof_reports").select("id, original_note").eq("ticket_id", id).limit(10000);
    if (reportError) throw new HttpError(503, "Ticket unavailable.");
    const reportIds = (reports ?? []).map((report) => report.id);
    const { data: before } = reportIds.length ? await admin.from("civicproof_media").select("id")
      .in("report_id", reportIds).eq("public_approved", true).limit(20) : { data: [] };
    const { data: events } = await admin.from("civicproof_ticket_events").select("event_type, new_state, created_at")
      .eq("ticket_id", id).order("created_at", { ascending: false }).limit(100);
    const repairIds = (events ?? []).filter((event) => event.event_type === "repair_uploaded")
      .map((event) => (event.new_state as { media_id?: string } | null)?.media_id).filter((value): value is string => typeof value === "string");
    const { data: after } = repairIds.length ? await admin.from("civicproof_media").select("id")
      .in("id", repairIds).eq("public_approved", true) : { data: [] };
    const timeline = (events ?? []).filter((event) => ["created", "status_changed", "report_linked"].includes(event.event_type))
      .map((event) => ({ type: event.event_type, at: event.created_at,
        status: event.event_type === "status_changed" ? (event.new_state as { status?: string } | null)?.status ?? null : null }));
    const demo = Boolean(reports?.length && reports.every((report) => report.original_note.startsWith("SYNTHETIC TEST FIXTURE:")));
    return Response.json({ ticket: publicTicket(ticket, reportIds.length, demo), before: (before ?? []).map((m) => m.id), after: (after ?? []).map((m) => m.id), timeline });
  } catch (error) { return errorResponse(error); }
}
