import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, Clock } from "lucide-react";
import { flatLabel } from "@aangan/core";
import { EmptyRow, SectionCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { intlTag } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { cancelBooking, setAmenityActive } from "./actions";
import { AmenityForm } from "./amenity-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.amenities") };
}

type Amenity = { id: string; name: string; description: string | null; open_time: string; close_time: string; slot_minutes: number; advance_days: number; active: boolean };
type Mine = { id: string; starts_at: string; amenity_id: string; amenity: { name: string } | null; unit: { number: string; block: { name: string } | null } | null };

const hm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h! % 12 === 0 ? 12 : h! % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h! < 12 ? "am" : "pm"}`;
};
const when = (iso: string, tag: string) => new Date(iso).toLocaleString(tag, { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dayOf = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);

export default async function AmenitiesPage() {
  const t = await getT();
  const locale = await getLocale();
  const tag = intlTag(locale);
  const slotText = (mins: number) => (mins % 60 === 0 ? t(mins === 60 ? "amenities.slotHour" : "amenities.slotHours", { n: mins / 60 }) : t("amenities.slotMinutes", { n: mins }));
  const { supabase, society, can } = await requireSociety();
  if (!society) return <EmptyState icon={CalendarDays} title={t("amenities.joinTitle")} body={t("amenities.joinBody")} />;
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
      <PageHeader title={t("nav.amenities")} description={t("amenities.pageDesc", { society: society.name })} />
      {manager && <AmenityForm />}

      {amenities.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("amenities.emptyTitle")} body={manager ? t("amenities.emptyManager") : t("amenities.emptyResident")} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
          {amenities.map((a) => (
            <div key={a.id} className="flex flex-col rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold">{a.name}</h2>
                {!a.active && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{t("amenities.closedBadge")}</span>}
              </div>
              {a.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>}
              <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="size-4 shrink-0" aria-hidden="true" /> {t("amenities.hoursLine", { open: hm(a.open_time), close: hm(a.close_time), slot: slotText(a.slot_minutes) })}
              </p>
              <div className="mt-4 flex items-center justify-between gap-3">
                {a.active ? (
                  <Link href={`/amenities/${a.id}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-brand hover:underline">
                    {t("amenities.seeAvailability")} <ChevronRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <span />
                )}
                {manager && (
                  <form action={setAmenityActive}>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="active" value={String(!a.active)} />
                    <button type="submit" className="min-h-9 text-xs text-muted-foreground underline hover:text-foreground">{a.active ? t("amenities.stopBookings") : t("amenities.reopen")}</button>
                  </form>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <SectionCard title={t("amenities.upcoming")}>
        {mine.length === 0 ? (
          <EmptyRow>{t("amenities.noUpcoming")}</EmptyRow>
        ) : (
          <ul className="divide-y">
            {mine.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{b.amenity?.name}</p>
                  <p className="text-xs text-muted-foreground">{when(b.starts_at, tag)}{b.unit ? ` · ${t("amenities.flat", { flat: flatLabel(b.unit) })}` : ""}</p>
                </div>
                <form action={cancelBooking}>
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="amenity" value={b.amenity_id} />
                  <input type="hidden" name="date" value={dayOf(b.starts_at)} />
                  <button type="submit" className="min-h-9 rounded-lg border px-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10">{t("amenities.cancel")}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
