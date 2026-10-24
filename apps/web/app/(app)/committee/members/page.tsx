import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { ASSIGNABLE_ROLES, requireCommittee } from "@/lib/committee";
import { getT } from "@/lib/i18n-server";
import { addRole, removeRole } from "../actions";
import { flatLabel } from "@aangan/core";
import { X } from "lucide-react";
import { NativeSelect } from "@aangan/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("cm.members.title") };
}

type Member = {
  id: string;
  relation: string;
  profile_id: string;
  profile: { full_name: string } | null;
  unit: { number: string; block: { name: string } | null } | null;
  roles: { role: string }[];
};

const ROLE_KEYS = ["resident", "secretary", "treasurer", "committee_member", "facility_manager", "auditor", "president"] as const;
const RELATION_KEYS = ["owner", "tenant", "family", "caretaker", "staff", "none"] as const;

export default async function MembersPage() {
  const { supabase, user, society, can } = await requireCommittee();
  const t = await getT();
  const roleLabel = (r: string) => ((ROLE_KEYS as readonly string[]).includes(r) ? t(`cm.roles.${r as (typeof ROLE_KEYS)[number]}`) : r);
  const relationLabel = (r: string) => ((RELATION_KEYS as readonly string[]).includes(r) ? t(`cm.relations.${r as (typeof RELATION_KEYS)[number]}`) : r);
  const { data } = await supabase
    .from("memberships")
    .select("id, relation, profile_id, profile:profiles!memberships_profile_id_fkey(full_name), unit:units(number, block:blocks(name)), roles:membership_roles(role)")
    .eq("society_id", society.id)
    .eq("status", "active")
    .order("created_at");
  const members = (data ?? []) as unknown as Member[];

  return (
    <div className="space-y-6">
      <PageHeader title={t("cm.members.title")} description={t("cm.members.count", { count: members.length, society: society.name })} />
      <CommitteeTabs />
      <ul className="divide-y rounded-xl border bg-card">
        {members.map((m) => {
          const roles = m.roles.map((r) => r.role);
          const addable = ASSIGNABLE_ROLES.filter((r) => !roles.includes(r.value));
          return (
            <li key={m.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{m.profile?.full_name ?? t("cm.members.unknown")}</p>
                <p className="text-sm text-muted-foreground">{m.unit ? `${flatLabel(m.unit)} · ${relationLabel(m.relation)}` : t("cm.members.committee")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {roles.map((role) => (
                  <form key={role} action={removeRole} className="inline-flex">
                    <input type="hidden" name="membership" value={m.id} />
                    <input type="hidden" name="role" value={role} />
                    <input type="hidden" name="self" value={m.profile_id === user.id ? "1" : "0"} />
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                      {roleLabel(role)}
                      {can("roles.manage") && role !== "resident" && !(role === "president" && m.profile_id === user.id) && (
                        <button type="submit" aria-label={t("cm.members.removeAria", { role: roleLabel(role), name: m.profile?.full_name ?? t("cm.members.unknown") })} className="ms-1 inline-flex size-6 items-center justify-center rounded-full hover:bg-background">
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </form>
                ))}
                {can("roles.manage") && addable.length > 0 && (
                  <form action={addRole} className="inline-flex items-center gap-2">
                    <input type="hidden" name="membership" value={m.id} />
                    <label className="sr-only" htmlFor={`role-${m.id}`}>{t("cm.members.addRoleLabel")}</label>
                    <NativeSelect id={`role-${m.id}`} name="role" size="sm">
                      {addable.map((r) => (
                        <option key={r.value} value={r.value}>{roleLabel(r.value)}</option>
                      ))}
                    </NativeSelect>
                    <SubmitButton variant="outline" size="sm">{t("cm.members.addRole")}</SubmitButton>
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
