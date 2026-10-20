import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft, Clock } from "lucide-react";
import { amenitySlots, dateRange, flatLabel, istToday } from "@aangan/core";
import { Alert, cn } from "@aangan/ui";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { requireSociety } from "@/lib/society";
import { bookSlot, cancelBooking } from "../actions";

export const metadata: Metadata = { title: "Book an amenity" };

type Amenity = { id: string; name: string; description: string | null; open_time: string; close_time: string; slot_minutes: number; advance_days: number; active: boolean };
type Booking = { id: string; starts_at: string; ends_at: string; unit_id: string; unit: { number: string; block: { name: string } | null } | null };
type MyUnit = { unit_id: string; unit: { number: string; block: { name: string } | null } };

const MESSAGES: Record<string, { kind: "success" | "error"; text: string }> = {
  booked: { kind: "success", text: "Booked. It's on your list, and it frees up if you cancel." },
  cancelled: { kind: "success", text: "Booking cancelled." },
  taken: { kind: "error", text: "Someone just took that slot. Pick another one." },
  past: { kind: "error", text: "That time has already passed." },
  far: { kind: "error", text: "That's too far ahead to book yet." },
  hours: { kind: "error", text: "That slot is outside the opening hours." },
  limit: { kind: "error", text: "Your flat already has 3 upcoming bookings here. Cancel one to book another." },
  denied: { kind: "error", text: "Only members of the flat can book for it." },
  gone: { kind: "error", text: "That booking was already cancelled." },
  started: { kind: "error", text: "That booking has already started." },
  failed: { kind: "error", text: "Something went wrong. Try again." },
};

const dayLabel = (d: string, i: number) =>
  i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

export default async function AmenityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string; unit?: string; r?: string }>;
}) {
  const { id } = await params;
  const { date: dateParam, unit: unitParam, r } = await searchParams;
  const { supabase, user, society } = await requireSociety();
  if (!society) return <EmptyState icon={CalendarDays} title="Join your society first" body="Book the clubhouse and other shared spaces here." />;

  const { data } = await supabase
    .from("amenities")
    .select("id, name, description, open_time, close_time, slot_minutes, advance_days, active")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const amenity = data as Amenity;

  const today = istToday();
  const days = dateRange(today, Math.min(amenity.advance_days + 1, 15));
  const date = days.includes(dateParam ?? "") ? (dateParam as string) : today;
  const slots = amenitySlots(date, amenity.open_time.slice(0, 5), amenity.close_time.slice(0, 5), amenity.slot_minutes);

  const dayStart = new Date(slots[0]?.startsAt ?? `${date}T00:00:00Z`);
  const dayEnd = new Date(slots.at(-1)?.endsAt ?? `${date}T23:59:59Z`);
  const [{ data: bookingRows }, { data: unitRows }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at, unit_id, unit:units(number, block:blocks(name))")
      .eq("amenity_id", id)
      .eq("status", "confirmed")
      .gte("starts_at", dayStart.toISOString())
      .lt("starts_at", dayEnd.toISOString()),
    supabase
      .from("memberships")
      .select("unit_id, unit:units(number, block:blocks(name))")
      .eq("profile_id", user.id)
      .eq("society_id", society.id)
      .eq("status", "active")
      .not("unit_id", "is", null),
  ]);
  const bookings = new Map(((bookingRows ?? []) as unknown as Booking[]).map((b) => [new Date(b.starts_at).toISOString(), b]));
  const myUnits = (unitRows ?? []) as unknown as MyUnit[];
  const active = myUnits.find((u) => u.unit_id === unitParam) ?? myUnits[0];
  const myUnitIds = new Set(myUnits.map((u) => u.unit_id));
  const message = r ? MESSAGES[r] : undefined;
  const now = new Date().getTime();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/amenities" className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand hover:underline">
          <ChevronLeft className="size-4" aria-hidden="true" /> All amenities
        </Link>
        <PageHeader
          title={amenity.name}
          description={
            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5"><Clock className="size-4" aria-hidden="true" /> {slots[0]?.label.split(" – ")[0]} to {slots.at(-1)?.label.split(" – ")[1]}</span>
              {amenity.description && <span>{amenity.description}</span>}
            </span>
          }
        />
      </div>

      {message && <Alert variant={message.kind}>{message.text}</Alert>}
      {!amenity.active && <Alert variant="warning">Bookings are closed for this amenity.</Alert>}

      <nav aria-label="Choose a day" className="-mx-1 flex gap-1.5 overflow-x-auto pb-1">
        {days.map((d, i) => (
          <Link
            key={d}
            href={`/amenities/${id}?date=${d}${active ? `&unit=${active.unit_id}` : ""}`}
            aria-current={d === date ? "date" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors",
              d === date ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-accent",
            )}
          >
            {dayLabel(d, i)}
          </Link>
        ))}
      </nav>

      {myUnits.length > 1 && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          Booking for flat:
          {myUnits.map((u) => (
            <Link
              key={u.unit_id}
              href={`/amenities/${id}?date=${date}&unit=${u.unit_id}`}
              className={cn("rounded-full border px-3 py-1 text-xs font-medium", u.unit_id === active?.unit_id ? "border-brand bg-brand-soft text-brand-strong" : "bg-card text-muted-foreground")}
            >
              {flatLabel(u.unit)}
            </Link>
          ))}
        </p>
      )}

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
        {slots.map((s) => {
          const b = bookings.get(new Date(s.startsAt).toISOString());
          const past = new Date(s.startsAt).getTime() <= now;
          const mine = b ? myUnitIds.has(b.unit_id) : false;
          return (
            <li
              key={s.startsAt}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border p-4",
                mine ? "border-brand/40 bg-brand-soft" : b || past ? "bg-muted/50" : "bg-card",
              )}
            >
              <div className="min-w-0">
                <p className={cn("text-sm font-medium tabular-nums", (b && !mine) || past ? "text-muted-foreground" : "")}>{s.label}</p>
                <p className="text-xs text-muted-foreground">
                  {b ? (mine ? "Booked by your flat" : `Booked · Flat ${flatLabel(b.unit)}`) : past ? "Passed" : "Available"}
                </p>
              </div>
              {b && mine && !past ? (
                <form action={cancelBooking}>
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="amenity" value={id} />
                  <input type="hidden" name="date" value={date} />
                  <button type="submit" className="min-h-9 rounded-lg border bg-card px-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10">Cancel</button>
                </form>
              ) : !b && !past && amenity.active && active ? (
                <form action={bookSlot}>
                  <input type="hidden" name="amenity" value={id} />
                  <input type="hidden" name="unit" value={active.unit_id} />
                  <input type="hidden" name="start" value={s.startsAt} />
                  <input type="hidden" name="date" value={date} />
                  <button type="submit" className="min-h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Book</button>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
      {myUnits.length === 0 && <p className="text-sm text-muted-foreground">You need to be linked to a flat to book. Ask your committee to check your membership.</p>}
    </div>
  );
}
