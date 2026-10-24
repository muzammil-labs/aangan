import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import { Input, Label, NativeSelect } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { getT } from "@/lib/i18n-server";
import { addStaff, toggleStaff } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("cm.staff.title") };
}

const TYPES = ["plumber", "electrician", "housekeeping", "security", "lift_technician", "gardener", "supervisor", "vendor"] as const;

export default async function StaffPage() {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  const { data } = await supabase.from("staff").select("id, name, staff_type, phone, active").eq("society_id", society.id).order("active", { ascending: false }).order("name");
  const manage = can("tickets.manage");
  const typeLabel = (v: string) => ((TYPES as readonly string[]).includes(v) ? t(`cm.staffTypes.${v as (typeof TYPES)[number]}`) : v.replace("_", " "));

  return (
    <div className="space-y-6">
      <PageHeader title={t("cm.staff.title")} description={t("cm.staff.description")} />
      <CommitteeTabs />
      {manage && (
        <form action={addStaff} className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_11rem_9rem_auto] lg:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="name">{t("cm.staff.name")}</Label>
            <Input id="name" name="name" required maxLength={80} placeholder={t("cm.staff.nameHint")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="type">{t("cm.staff.role")}</Label>
            <NativeSelect id="type" name="staff_type">
              {TYPES.map((v) => (<option key={v} value={v}>{typeLabel(v)}</option>))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone">{t("cm.staff.phone")}</Label>
            <Input id="phone" name="phone" type="tel" inputMode="tel" pattern="\+?[0-9 ]{8,16}" placeholder={t("cm.staff.phoneHint")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="preferred_lang">{t("cm.staff.lang")}</Label>
            <NativeSelect id="preferred_lang" name="preferred_lang" defaultValue="te">
              {/* i18n-ok: each language is named in itself */}
              <option value="te">తెలుగు</option>
              <option value="en">English</option>
            </NativeSelect>
          </div>
          <SubmitButton>{t("cm.staff.add")}</SubmitButton>
        </form>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {(data ?? []).length === 0 && <li className="p-4 text-sm text-muted-foreground">{t("cm.staff.none")}</li>}
        {(data ?? []).map((s) => (
          <li key={s.id as string} className="flex items-center justify-between gap-3 p-4 text-sm">
            <span className={s.active ? "" : "text-muted-foreground line-through"}>
              <span className="font-medium">{s.name as string}</span>
              {s.staff_type ? <span className="ms-2 text-muted-foreground">{typeLabel(String(s.staff_type))}</span> : null}
              {s.phone ? <span className="ms-2 text-muted-foreground">{s.phone as string}</span> : null}
            </span>
            {manage && (
              <form action={toggleStaff}>
                <input type="hidden" name="id" value={s.id as string} />
                <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                <SubmitButton variant="outline" size="sm">{s.active ? t("cm.staff.deactivate") : t("cm.staff.reactivate")}</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
