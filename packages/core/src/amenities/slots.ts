// Amenity slots are defined in India time (IST, UTC+5:30, no daylight saving), matching the database's 'Asia/Kolkata'.

const IST_OFFSET_MINUTES = 330;

/** The instant (ISO, UTC) of `hhmm` on `date` (YYYY-MM-DD) in India time. */
export function istInstant(date: string, hhmm: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!, h!, min! - IST_OFFSET_MINUTES)).toISOString();
}

/** Today's date (YYYY-MM-DD) in India time. */
export function istToday(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** `days` consecutive dates starting at `from` (YYYY-MM-DD). */
export function dateRange(from: string, days: number): string[] {
  const [y, m, d] = from.split("-").map(Number);
  return Array.from({ length: days }, (_, i) => new Date(Date.UTC(y!, m! - 1, d! + i)).toISOString().slice(0, 10));
}

export interface Slot {
  startsAt: string; // ISO UTC
  endsAt: string;
  label: string; // "6:00 am – 7:00 am"
}

const clock = (minutes: number) => {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h24 % 12 === 0 ? 12 : h24 % 12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "am" : "pm"}`;
};
const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

/** Every bookable slot on `date`: from opening, each `slotMinutes` long, the last one ending at or before closing. */
export function amenitySlots(date: string, open: string, close: string, slotMinutes: number): Slot[] {
  const slots: Slot[] = [];
  for (let start = minutesOf(open); start + slotMinutes <= minutesOf(close); start += slotMinutes) {
    const hh = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
    slots.push({
      startsAt: istInstant(date, hh(start)),
      endsAt: istInstant(date, hh(start + slotMinutes)),
      label: `${clock(start)} – ${clock(start + slotMinutes)}`,
    });
  }
  return slots;
}
