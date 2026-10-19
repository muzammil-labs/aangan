import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { ASSIGNABLE_ROLES, ROLE_LABELS, requireCommittee } from "@/lib/committee";
import { addRole, removeRole } from "../actions";

export const metadata: Metadata = { title: "Members" };

type Member = {
  id: string;
  relation: string;
  profile_id: string;
  profile: { full_name: string } | null;
  unit: { number: string; block: { name: string } | null } | null;
  roles: { role: string }[];
};

export default async function MembersPage() {
  const { supabase, user, society, can } = await requireCommittee();
  const { data } = await supabase
    .from("memberships")
    .select("id, relation, profile_id, profile:profiles!memberships_profile_id_fkey(full_name), unit:units(number, block:blocks(name)), roles:membership_roles(role)")
    .eq("society_id", society.id)
    .eq("status", "active")
    .order("created_at");
  const members = (data ?? []) as unknown as Member[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Members</h1>
        <p className="text-sm text-muted-foreground">{members.length} active in {society.name}</p>
      </div>
      <CommitteeTabs />
      <ul className="divide-y rounded-xl border bg-card">
        {members.map((m) => {
          const roles = m.roles.map((r) => r.role);
          const addable = ASSIGNABLE_ROLES.filter((r) => !roles.includes(r.value));
          return (
            <li key={m.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{m.profile?.full_name ?? "Unknown"}</p>
                <p className="text-sm text-muted-foreground">{m.unit ? `${m.unit.block?.name}-${m.unit.number} · ${m.relation}` : "Committee"}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {roles.map((role) => (
                  <form key={role} action={removeRole} className="inline-flex">
                    <input type="hidden" name="membership" value={m.id} />
                    <input type="hidden" name="role" value={role} />
                    <input type="hidden" name="self" value={m.profile_id === user.id ? "1" : "0"} />
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                      {ROLE_LABELS[role] ?? role}
                      {can("roles.manage") && role !== "resident" && !(role === "president" && m.profile_id === user.id) && (
                        <button type="submit" aria-label={`Remove ${ROLE_LABELS[role] ?? role} role from ${m.profile?.full_name}`} className="ms-1 inline-flex size-6 items-center justify-center rounded-full hover:bg-background">
                          ×
                        </button>
                      )}
                    </span>
                  </form>
                ))}
                {can("roles.manage") && addable.length > 0 && (
                  <form action={addRole} className="inline-flex items-center gap-2">
                    <input type="hidden" name="membership" value={m.id} />
                    <label className="sr-only" htmlFor={`role-${m.id}`}>Add a role</label>
                    <select id={`role-${m.id}`} name="role" className="h-9 rounded-lg border border-input bg-card px-2 text-xs">
                      {addable.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                    <SubmitButton variant="outline" className="h-9 text-xs">Add role</SubmitButton>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
