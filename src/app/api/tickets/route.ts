import { listPublicTickets } from "@/lib/server/public-tickets";
import { errorResponse } from "@/lib/server/officer";

export const dynamic = "force-dynamic";
export async function GET() {
  try { return Response.json({ tickets: await listPublicTickets(), refreshedAt: new Date().toISOString() }); }
  catch (error) { return errorResponse(error); }
}
