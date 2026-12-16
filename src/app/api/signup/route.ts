import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { errorResponse, HttpError, requireSameOrigin, sessionClient } from "@/lib/server/officer";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { limitedJson } from "@/lib/server/request-body";

export const runtime = "nodejs";
const inputSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(256),
  role: z.enum(["citizen", "officer"]),
  code: z.string().max(100).optional(),
  mode: z.enum(["signup", "claim"]).default("signup"),
});
const attempts = new Map<string, { count: number; until: number }>();

function checkCode(code?: string) {
  const expected = process.env.CIVICPROOF_OFFICER_CODE;
  if (!expected) throw new HttpError(503, "Officer registration is unavailable.");
  const a = Buffer.from(code ?? ""), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(403, "Invalid officer code.");
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const key = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
    const now = Date.now();
    const entry = attempts.get(key);
    if (!entry || entry.until <= now) attempts.set(key, { count: 1, until: now + 60_000 });
    else if (++entry.count > 8) throw new HttpError(429, "Too many attempts. Try again in a minute.");
    let body: unknown;
    try { body = await limitedJson(request); } catch { throw new HttpError(400, "Invalid request."); }
    const parsed = inputSchema.safeParse(body);
    if (!parsed.success) throw new HttpError(400, "Enter a valid email and a password of at least 8 characters.");
    const { email, password, role, code, mode } = parsed.data;
    if (role === "officer") checkCode(code);
    if (mode === "claim" && role !== "officer") throw new HttpError(400, "Invalid registration mode.");
    const client = await sessionClient();
    const result = mode === "claim"
      ? await client.auth.signInWithPassword({ email, password })
      : await client.auth.signUp({ email, password });
    if (result.error) throw new HttpError(400, "Registration failed. Check your details or sign in to an existing account.");
    if (!result.data.session || !result.data.user) {
      return Response.json({ confirmationRequired: true, role });
    }
    if (role === "officer") {
      const admin = getSupabaseAdmin();
      const { data: ward, error: wardError } = await admin.from("civicproof_wards").select("id").eq("name", "Buildathon Demo Ward").maybeSingle();
      if (wardError || !ward) throw new HttpError(503, "The officer ward is not configured.");
      const { error } = await admin.rpc("civicproof_claim_officer", { p_user: result.data.user.id, p_ward: ward.id });
      if (error) {
        if (error.code === "23505") throw new HttpError(409, "The officer slot is already occupied.");
        throw new HttpError(503, "Officer registration is unavailable until the database migration is applied.");
      }
    }
    return Response.json({ confirmationRequired: false, role });
  } catch (error) { return errorResponse(error); }
}
