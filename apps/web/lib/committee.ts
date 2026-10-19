import { notFound } from "next/navigation";
import { getMemberships, isCommittee, requireUser } from "@/lib/auth";

export type CommitteeContext = Awaited<ReturnType<typeof requireCommittee>>;

/** The signed-in committee member, their society and their permissions there (404 for everyone else). */
export async function requireCommittee() {
  const { supabase, user } = await requireUser();
  const memberships = await getMemberships(user.id);
  if (!isCommittee(memberships)) notFound();
  const membership = memberships.find(
    (m) => m.status === "active" && m.society && m.roles.some((r) => r.role !== "resident"),
  )!;
  const roles = membership.roles.map((r) => r.role);
  const { data: perms } = await supabase.from("role_permissions").select("permission").in("role", roles);
  const permissions = new Set((perms ?? []).map((p) => p.permission as string));
  return { supabase, user, society: membership.society!, roles, can: (p: string) => permissions.has(p) };
}

export const ASSIGNABLE_ROLES = [
  { value: "secretary", label: "Secretary" },
  { value: "treasurer", label: "Treasurer" },
  { value: "committee_member", label: "Committee member" },
  { value: "facility_manager", label: "Facility manager" },
  { value: "auditor", label: "Auditor" },
  { value: "president", label: "President" },
] as const;

export const ROLE_LABELS: Record<string, string> = {
  resident: "Resident",
  ...Object.fromEntries(ASSIGNABLE_ROLES.map((r) => [r.value, r.label])),
};
