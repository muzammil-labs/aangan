import { cache } from "react";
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

/** Who is signed in, from the verified session token. */
export type AuthUser = { id: string; email: string | null; user_metadata: Record<string, unknown> };

/**
 * The signed-in user, or a redirect to /login. The session token is verified locally against the project's public
 * signing key (`getClaims`), so pages don't make a network call to Supabase Auth just to learn who is asking.
 * Cached per request, so the layout and the page share one check.
 */
export const requireUser = cache(async () => {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const user: AuthUser = {
    id: claims.sub,
    email: typeof claims.email === "string" && claims.email ? claims.email : null,
    user_metadata: (claims.user_metadata as Record<string, unknown> | undefined) ?? {},
  };
  return { supabase, user };
});

/** The person's profile. Cached per request (the layout and the page both need it). */
export const getProfile = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, preferred_lang").eq("id", userId).maybeSingle();
  return data as { id: string; full_name: string; preferred_lang: string } | null;
});

/** Memberships straight from the database, bypassing the per-request cache (use after changing them). */
export async function fetchMemberships(userId: string): Promise<Membership[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("id, status, relation, society:societies(id, name), unit:units(number, block:blocks(name)), roles:membership_roles(role)")
    .eq("profile_id", userId)
    .order("created_at", { ascending: true });
  return (data ?? []) as unknown as Membership[];
}

/** The person's memberships. Cached per request (the layout, the page and `requireSociety` all need them). */
export const getMemberships = cache(fetchMemberships);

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
