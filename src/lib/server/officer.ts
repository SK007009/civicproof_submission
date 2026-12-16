import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "../database.types";
import { getSupabaseAdmin } from "./supabase-admin";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  // Next may normalize the internal URL to localhost; the Host header retains
  // the authority the browser actually requested.
  const expected = host ? `${new URL(request.url).protocol}//${host}` : null;
  if (!origin || !expected || origin !== expected) throw new HttpError(403, "A same-origin request is required.");
}

export async function sessionClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new HttpError(503, "Officer sign-in is not configured.");
  const jar = await cookies();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (entries) => entries.forEach(({ name, value, options }) => jar.set(name, value, {
        ...options, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
      })),
    },
  });
}

export type OfficerContext = { userId: string; wardId: string | null; role: "officer" | "admin" };

export async function requireOfficer(): Promise<OfficerContext> {
  const client = await sessionClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new HttpError(401, "Sign in to access the officer workspace.");
  const { data: profile, error: profileError } = await getSupabaseAdmin().from("civicproof_profiles")
    .select("role, ward_id").eq("user_id", user.id).maybeSingle();
  if (profileError || !profile || (profile.role !== "officer" && profile.role !== "admin") || (profile.role === "officer" && !profile.ward_id)) {
    throw new HttpError(403, "This account has no CivicProof officer scope.");
  }
  return { userId: user.id, wardId: profile.ward_id, role: profile.role };
}

export async function officerTicket(id: string, officer: OfficerContext) {
  const { data: ticket, error } = await getSupabaseAdmin().from("civicproof_tickets").select("*").eq("id", id).maybeSingle();
  if (error) throw new HttpError(503, "The ticket could not be loaded.");
  if (!ticket) throw new HttpError(404, "Ticket not found.");
  if (officer.role !== "admin" && ticket.ward_id !== officer.wardId) throw new HttpError(403, "This ticket is outside your ward.");
  return ticket;
}

export async function officerReport(id: string, officer: OfficerContext) {
  const { data: report, error } = await getSupabaseAdmin().from("civicproof_reports").select("*").eq("id", id).maybeSingle();
  if (error) throw new HttpError(503, "The report could not be loaded.");
  if (!report) throw new HttpError(404, "Report not found.");
  const ticket = await officerTicket(report.ticket_id, officer);
  return { report, ticket };
}

export async function appendEvent(ticketId: string, actorId: string, eventType: string, reason: string, newState: unknown, previousState: unknown = null) {
  const { error } = await getSupabaseAdmin().from("civicproof_ticket_events").insert({
    ticket_id: ticketId, actor_id: actorId, event_type: eventType, reason,
    new_state: newState, previous_state: previousState,
  });
  if (error) throw new HttpError(503, "The audit record could not be saved. Please retry.");
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  console.error("CivicProof officer request failed.", error instanceof Error ? error.message : "unknown error");
  return Response.json({ error: "The officer service is unavailable. Please retry." }, { status: 503 });
}
