import { getMemberships, requireUser } from "@/lib/auth";
import { flatLabel } from "@aangan/core";

/** The signed-in person's current society: their first active membership (society switcher comes later). */
export async function requireSociety() {
  const { supabase, user } = await requireUser();
  const memberships = await getMemberships(user.id);
  const active = memberships.filter((m) => m.status === "active" && m.society);
  const current = active[0] ?? null;
  const roles = new Set(active.filter((m) => m.society?.id === current?.society?.id).flatMap((m) => m.roles.map((r) => r.role)));
  const { data: perms } = roles.size
    ? await supabase.from("role_permissions").select("permission").in("role", [...roles])
    : { data: [] as { permission: string }[] };
  const permissions = new Set((perms ?? []).map((p) => p.permission));
  const myUnits = active.filter((m) => m.society?.id === current?.society?.id && m.unit).map((m) => ({ id: m.id, label: flatLabel(m.unit) }));
  return { supabase, user, society: current?.society ?? null, membership: current, myUnits, can: (p: string) => permissions.has(p) };
}

export const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Fixed — please confirm",
  closed: "Closed",
};

export const STATUS_STYLES: Record<string, string> = {
  open: "bg-marigold-soft text-marigold-strong",
  assigned: "bg-secondary text-secondary-foreground",
  in_progress: "bg-secondary text-secondary-foreground",
  resolved: "bg-brand-soft text-brand-strong",
  closed: "bg-muted text-muted-foreground",
};
