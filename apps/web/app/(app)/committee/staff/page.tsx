import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import { Input, Label, NativeSelect } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { addStaff, toggleStaff } from "../actions";

export const metadata: Metadata = { title: "Staff" };

const TYPES = ["plumber", "electrician", "housekeeping", "security", "lift_technician", "gardener", "supervisor", "vendor"];

export default async function StaffPage() {
  const { supabase, society, can } = await requireCommittee();
  const { data } = await supabase.from("staff").select("id, name, staff_type, phone, active").eq("society_id", society.id).order("active", { ascending: false }).order("name");
  const manage = can("tickets.manage");

  return (
    <div className="space-y-6">
      <PageHeader title="Staff" description={<>People complaints can be assigned to.</>} />
      <CommitteeTabs />
      {manage && (
        <form action={addStaff} className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_11rem_9rem_auto] lg:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required maxLength={80} placeholder="Ramesh" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="type">Role</Label>
            <NativeSelect id="type" name="staff_type">
              {TYPES.map((t) => (<option key={t} value={t}>{t.replace("_", " ")}</option>))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone">WhatsApp number</Label>
            <Input id="phone" name="phone" type="tel" inputMode="tel" pattern="\+?[0-9 ]{8,16}" placeholder="98765 43210" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="preferred_lang">Job link language</Label>
            <NativeSelect id="preferred_lang" name="preferred_lang" defaultValue="te">
              <option value="te">తెలుగు</option>
              <option value="en">English</option>
            </NativeSelect>
          </div>
          <SubmitButton>Add</SubmitButton>
        </form>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {(data ?? []).length === 0 && <li className="p-4 text-sm text-muted-foreground">No staff yet.</li>}
        {(data ?? []).map((s) => (
          <li key={s.id as string} className="flex items-center justify-between gap-3 p-4 text-sm">
            <span className={s.active ? "" : "text-muted-foreground line-through"}>
              <span className="font-medium">{s.name as string}</span>
              {s.staff_type ? <span className="ms-2 text-muted-foreground">{String(s.staff_type).replace("_", " ")}</span> : null}
              {s.phone ? <span className="ms-2 text-muted-foreground">{s.phone as string}</span> : null}
            </span>
            {manage && (
              <form action={toggleStaff}>
                <input type="hidden" name="id" value={s.id as string} />
                <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                <SubmitButton variant="outline" size="sm">{s.active ? "Deactivate" : "Reactivate"}</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
