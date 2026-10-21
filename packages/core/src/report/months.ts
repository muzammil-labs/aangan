// Helpers for the monthly report (public.monthly_report, migration 0024). Months are first-of-month dates
// (YYYY-MM-DD) in India time; the URL uses YYYY-MM.

/** "2026-10" → "2026-10-01"; anything that is not a real month → null. */
export function parseReportMonth(input: string): string | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(input);
  return m ? `${m[1]}-${m[2]}-01` : null;
}

/** "2026-10-01" → "2026-10" (the form used in addresses). */
export const monthSlug = (monthStart: string) => monthStart.slice(0, 7);

/** The `count` months ending with the one that contains `today` (YYYY-MM-DD), newest first, as first-of-month dates. */
export function recentMonths(today: string, count: number): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    return d.toISOString().slice(0, 10);
  });
}

/** True when `monthStart` is after the month that contains `today`: such a report cannot exist yet. */
export const isFutureMonth = (monthStart: string, today: string) => monthStart.slice(0, 7) > today.slice(0, 7);

/**
 * Whole-number shares of a total that always add up to 100 (largest-remainder method), so a list of percentages on
 * a page never reads 99 or 101. Returns zeros when there is nothing to share.
 */
export function shareOf(parts: number[]): number[] {
  const total = parts.reduce((a, b) => a + b, 0);
  if (total <= 0) return parts.map(() => 0);
  const exact = parts.map((p) => (p / total) * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, rem: x - Math.floor(x) }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i]! += 1;
    left -= 1;
  }
  return floors;
}
