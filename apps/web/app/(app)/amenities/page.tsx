import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, Clock } from "lucide-react";
import { flatLabel } from "@aangan/core";
import { EmptyRow, SectionCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { requireSociety } from "@/lib/society";
import { cancelBooking, setAmenityActive } from "./actions";
import { AmenityForm } from "./amenity-form";

export const metadata: Metadata = { title: "Amenities" };

type Amenity = { id: string; name: string; description: string | null; open_time: string; close_time: string; slot_minutes: number; advance_days: number; active: boolean };
type Mine = { id: string; starts_at: string; amenity_id: string; amenity: { name: string } | null; unit: { number: string; block: { name: string } | null } | null };

const hm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h! % 12 === 0 ? 12 : h! % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h! < 12 ? "am" : "pm"}`;
};
const slotText = (mins: number) => (mins % 60 === 0 ? `${mins / 60} hour${mins === 60 ? "" : "s"}` : `${mins} minutes`);
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dayOf = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);

export default async function AmenitiesPage() {
  const { supabase, society, can } = await requireSociety();
  if (!society) return <EmptyState icon={CalendarDays} title="Join your society first" body="Book the clubhouse and other shared spaces here." />;
  const manager = can("notices.manage");

  const [{ data: amenityRows }, { data: mineRows }] = await Promise.all([
    supabase.from("amenities").select("id, name, description, open_time, close_time, slot_minutes, advance_days, active").eq("society_id", society.id).order("name"),
    supabase
      .from("bookings")
      .select("id, starts_at, amenity_id, amenity:amenities(name), unit:units(number, block:blocks(name))")
      .eq("society_id", society.id)
      .eq("status", "confirmed")
      .gt("starts_at", new Date().toISOString())
      .in("unit_id", (await supabase.from("memberships").select("unit_id").eq("society_id", society.id).eq("status", "active").not("unit_id", "is", null)).data?.map((m) => m.unit_id as string) ?? [])
      .order("starts_at")
      .limit(20),
  ]);
  const amenities = ((amenityRows ?? []) as Amenity[]).filter((a) => a.active || manager);
  const mine = (mineRows ?? []) as unknown as Mine[];

  return (
    <div className="space-y-8">
      <PageHeader title="Amenities" description={`${society.name} · book the clubhouse, courts and shared spaces`} />
      {manager && <AmenityForm />}

      {amenities.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No amenities yet" body={manager ? "Add your clubhouse or party hall above so residents can book it." : "When your committee adds the clubhouse or other shared spaces, you can book them here."} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
          {amenities.map((a) => (
            <div key={a.id} className="flex flex-col rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold">{a.name}</h2>
                {!a.active && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Closed to bookings</span>}
              </div>
              {a.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>}
              <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="size-4 shrink-0" aria-hidden="true" /> {hm(a.open_time)} to {hm(a.close_time)} · {slotText(a.slot_minutes)} slots
              </p>
              <div className="mt-4 flex items-center justify-between gap-3">
                {a.active ? (
                  <Link href={`/amenities/${a.id}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-brand hover:underline">
                    See availability <ChevronRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <span />
                )}
                {manager && (
                  <form action={setAmenityActive}>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="active" value={String(!a.active)} />
                    <button type="submit" className="min-h-9 text-xs text-muted-foreground underline hover:text-foreground">{a.active ? "Stop bookings" : "Reopen"}</button>
                  </form>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <SectionCard title="Your upcoming bookings">
        {mine.length === 0 ? (
          <EmptyRow>No upcoming bookings for your flat.</EmptyRow>
        ) : (
          <ul className="divide-y">
            {mine.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{b.amenity?.name}</p>
                  <p className="text-xs text-muted-foreground">{when(b.starts_at)}{b.unit ? ` · Flat ${flatLabel(b.unit)}` : ""}</p>
                </div>
                <form action={cancelBooking}>
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="amenity" value={b.amenity_id} />
                  <input type="hidden" name="date" value={dayOf(b.starts_at)} />
                  <button type="submit" className="min-h-9 rounded-lg border px-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10">Cancel</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
