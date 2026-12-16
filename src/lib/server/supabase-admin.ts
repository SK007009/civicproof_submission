import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";

let cachedClient: ReturnType<typeof createClient<Database>> | undefined;

export function getSupabaseAdmin() {
  if (cachedClient) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Supabase server credentials are not configured.");
  }

  cachedClient = createClient<Database>(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cachedClient;
}
