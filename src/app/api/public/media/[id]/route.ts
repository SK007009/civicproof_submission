import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { errorResponse, HttpError } from "@/lib/server/officer";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, "Image not found.");
    const admin = getSupabaseAdmin();
    const { data: media } = await admin.from("civicproof_media").select("public_storage_key, public_approved")
      .eq("id", id).eq("public_approved", true).maybeSingle();
    if (!media?.public_storage_key?.startsWith("approved/")) throw new HttpError(404, "Image not found.");
    const { data: image, error } = await admin.storage.from("civicproof-evidence-private").download(media.public_storage_key);
    if (error || !image) throw new HttpError(404, "Image not found.");
    return new Response(await image.arrayBuffer(), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=60", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return errorResponse(error); }
}
