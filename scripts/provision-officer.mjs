import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const userId = args[args.indexOf("--user-id") + 1];
if (!args.includes("--confirm") || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId ?? "")) {
  console.error("Usage: node --env-file=.env.local scripts/provision-officer.mjs --user-id <existing-auth-user-uuid> --confirm");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Supabase server credentials are missing.");
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: user, error: userError } = await admin.auth.admin.getUserById(userId);
if (userError || !user.user) throw new Error("The specified Auth user does not exist.");
const { data: ward, error: wardError } = await admin.from("civicproof_wards").select("id").eq("name", "Buildathon Demo Ward").single();
if (wardError || !ward) throw new Error("The Buildathon Demo Ward is missing; apply migrations 0001–0003 first.");
const { data: existing, error: existingError } = await admin.from("civicproof_profiles").select("role, ward_id").eq("user_id", userId).maybeSingle();
if (existingError) throw new Error("Could not check the existing CivicProof profile.");
if (existing) {
  if (existing.role === "officer" && existing.ward_id === ward.id) { console.log("Officer is already scoped to the demo ward."); process.exit(0); }
  throw new Error("This user already has a different CivicProof role or ward. Review it manually.");
}
const { error } = await admin.from("civicproof_profiles").insert({ user_id: userId, role: "officer", ward_id: ward.id });
if (error) throw new Error("Officer provisioning failed.");
console.log("Existing Auth user scoped to the Buildathon Demo Ward.");
