import "server-only";
import { getSupabaseAdmin } from "./supabase-admin";
import { HttpError } from "./officer";

export function publicTicket(ticket: {
  id: string; category: string; severity: string; possible_critical: boolean; latitude: number; longitude: number;
  status: string; sla_due_at: string; created_at: string; resolved_at: string | null;
}, reportCount: number, demo = false) {
  return {
    id: ticket.id, category: ticket.category, severity: ticket.severity, possibleCritical: ticket.possible_critical,
    latitude: Math.round(ticket.latitude * 1000) / 1000, longitude: Math.round(ticket.longitude * 1000) / 1000,
    status: ticket.status, slaDueAt: ticket.sla_due_at, createdAt: ticket.created_at, resolvedAt: ticket.resolved_at, reportCount, demo,
  };
}

export async function listPublicTickets() {
  const admin = getSupabaseAdmin();
  const { data: tickets, error } = await admin.from("civicproof_tickets")
    .select("id, category, severity, possible_critical, latitude, longitude, status, sla_due_at, created_at, resolved_at")
    .neq("status", "closed").order("created_at", { ascending: false }).limit(300);
  if (error) throw new HttpError(503, "The public map is temporarily unavailable.");
  const ids = (tickets ?? []).map((ticket) => ticket.id);
  const { data: reports, error: countError } = ids.length
    ? await admin.from("civicproof_reports").select("ticket_id, original_note").in("ticket_id", ids).limit(10000)
    : { data: [], error: null };
  if (countError) throw new HttpError(503, "Report counts are temporarily unavailable.");
  const counts = new Map<string, number>();
  const demoCounts = new Map<string, number>();
  for (const report of reports ?? []) counts.set(report.ticket_id, (counts.get(report.ticket_id) ?? 0) + 1);
  for (const report of reports ?? []) if (report.original_note.startsWith("SYNTHETIC TEST FIXTURE:")) demoCounts.set(report.ticket_id, (demoCounts.get(report.ticket_id) ?? 0) + 1);
  return (tickets ?? []).map((ticket) => publicTicket(ticket, counts.get(ticket.id) ?? 0, Boolean(counts.get(ticket.id) && counts.get(ticket.id) === demoCounts.get(ticket.id))));
}
