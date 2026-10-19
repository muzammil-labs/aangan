import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import { Input } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { requireCommittee } from "@/lib/committee";
import { addStaff, toggleStaff } from "../actions";

export const metadata: Metadata = { title: "Staff" };

const TYPES = ["plumber", "electrician", "housekeeping", "security", "lift_technician", "gardener", "supervisor", "vendor"];

export default async function StaffPage() {
  const { supabase, society, can } = await requireCommittee();
  const { data } = await supabase.from("staff").select("id, name, staff_type, active").eq("society_id", society.id).order("active", { ascending: false }).order("name");
  const manage = can("tickets.manage");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Staff</h1>
        <p className="text-sm text-muted-foreground">People complaints can be assigned to.</p>
      </div>
      <CommitteeTabs />
      {manage && (
        <form action={addStaff} className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
          <div className="space-y-1.5">
            <label htmlFor="name" className="text-sm font-medium">Name</label>
            <Input id="name" name="name" required maxLength={80} placeholder="Ramesh" className="h-11" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="type" className="text-sm font-medium">Role</label>
            <select id="type" name="staff_type" className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm">
              {TYPES.map((t) => (<option key={t} value={t}>{t.replace("_", " ")}</option>))}
            </select>
          </div>
          <SubmitButton className="h-11 text-sm">Add</SubmitButton>
        </form>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {(data ?? []).length === 0 && <li className="p-4 text-sm text-muted-foreground">No staff yet.</li>}
        {(data ?? []).map((s) => (
          <li key={s.id as string} className="flex items-center justify-between gap-3 p-4 text-sm">
            <span className={s.active ? "" : "text-muted-foreground line-through"}>
              <span className="font-medium">{s.name as string}</span>
              {s.staff_type ? <span className="ms-2 text-muted-foreground">{String(s.staff_type).replace("_", " ")}</span> : null}
            </span>
            {manage && (
              <form action={toggleStaff}>
                <input type="hidden" name="id" value={s.id as string} />
                <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                <SubmitButton variant="outline" className="h-9 text-xs">{s.active ? "Deactivate" : "Reactivate"}</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
