import { errorResponse, HttpError, requireSameOrigin, sessionClient } from "@/lib/server/officer";
import { limitedJson } from "@/lib/server/request-body";
import { z } from "zod";

export const runtime = "nodejs";
const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(256) });
const attempts = new Map<string, { count: number; until: number }>();

export async function GET() {
  try {
    const client = await sessionClient();
    const { data: { user } } = await client.auth.getUser();
    return Response.json({ authenticated: Boolean(user), email: user?.email ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const key = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
    const now = Date.now(), entry = attempts.get(key);
    if (!entry || entry.until <= now) attempts.set(key, { count: 1, until: now + 60_000 });
    else if (++entry.count > 8) throw new HttpError(429, "Too many attempts. Try again in a minute.");
    let body: unknown;
    try { body = await limitedJson(request); } catch { throw new HttpError(400, "Invalid request."); }
    const parsed = credentials.safeParse(body);
    if (!parsed.success) throw new HttpError(400, "Enter a valid email and password.");
    const { error } = await (await sessionClient()).auth.signInWithPassword(parsed.data);
    if (error) throw new HttpError(401, "Sign-in failed. Check your credentials and email confirmation.");
    return Response.json({ authenticated: true });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const { error } = await (await sessionClient()).auth.signOut();
    if (error) throw new HttpError(503, "Sign-out failed.");
    return Response.json({ authenticated: false });
  } catch (error) { return errorResponse(error); }
}
