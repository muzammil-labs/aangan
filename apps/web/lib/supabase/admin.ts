import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * Service-role client: bypasses RLS. Server-only, and only for platform-admin actions and jobs,
 * always scoped to an explicit society (docs/specs/security.md §3).
 */
export function createAdminClient() {
  const env = supabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env || !serviceKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY isn't configured.");
  return createClient(env.url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
