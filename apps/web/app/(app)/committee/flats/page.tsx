import type { Metadata } from "next";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { requireCommittee } from "@/lib/committee";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Flats" };

type Unit = { id: string; number: string; area_sqft: number | null; block: { name: string } | null };

export default async function FlatsPage() {
  const { supabase, society, can } = await requireCommittee();
  const { data } = await supabase
    .from("units")
    .select("id, number, area_sqft, block:blocks(name, sort_order)")
    .eq("society_id", society.id)
    .order("number");
  const units = ((data ?? []) as unknown as Unit[]).sort((a, b) =>
    `${a.block?.name}-${a.number}`.localeCompare(`${b.block?.name}-${b.number}`, "en", { numeric: true }),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Flats</h1>
        <p className="text-sm text-muted-foreground">{units.length} flats in {society.name}</p>
      </div>
      <CommitteeTabs />

      {can("society.manage") && (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">Import from a spreadsheet</h2>
          <ol className="list-decimal space-y-1 ps-5 text-sm text-muted-foreground">
            <li>
              <a href="/committee/flats/template" className="text-primary underline">Download the template</a>, or use your own sheet
              with columns for block and flat (area, owner email/phone and opening due are optional).
            </li>
            <li>In Excel: File → Save As → <strong>CSV UTF-8</strong>.</li>
            <li>Upload it below. Owners whose email is in the sheet are approved automatically when they join.</li>
          </ol>
          <ImportForm />
        </section>
      )}

      <section className="rounded-xl border bg-card">
        {units.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No flats yet.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-px bg-border sm:grid-cols-6">
            {units.map((u) => (
              <li key={u.id} className="bg-card p-3 text-center text-sm">
                <span className="font-medium">{u.block?.name}-{u.number}</span>
                {u.area_sqft && <span className="block text-xs text-muted-foreground">{u.area_sqft} sq ft</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
