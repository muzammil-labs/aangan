import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const COMMITTEE_ROLES = ["president", "secretary", "treasurer", "committee_member", "facility_manager"] as const;

export type Membership = {
  id: string;
  status: "pending" | "active" | "left" | "rejected";
  relation: string;
  society: { id: string; name: string } | null;
  unit: { number: string; block: { name: string } | null } | null;
  roles: { role: string }[];
};

/** The signed-in user, or a redirect to /login. */
export async function requireUser() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function getProfile(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, preferred_lang").eq("id", userId).maybeSingle();
  return data as { id: string; full_name: string; preferred_lang: string } | null;
}

export async function getMemberships(userId: string): Promise<Membership[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("id, status, relation, society:societies(id, name), unit:units(number, block:blocks(name)), roles:membership_roles(role)")
    .eq("profile_id", userId)
    .order("created_at", { ascending: true });
  return (data ?? []) as unknown as Membership[];
}

export function isCommittee(memberships: Membership[]): boolean {
  return memberships.some(
    (m) => m.status === "active" && m.roles.some((r) => (COMMITTEE_ROLES as readonly string[]).includes(r.role)),
  );
}

/** Platform admins (Aangan staff) are listed by email in PLATFORM_ADMIN_EMAILS (comma-separated). */
export function isPlatformAdmin(email: string | undefined | null): boolean {
  if (!email) return false;
  const list = (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}
