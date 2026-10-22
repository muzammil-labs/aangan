// The pilot review (milestone 8, migration 0035): turns pilot_review()'s counts into the figures the PRD's success
// metrics talk about, each beside its baseline. Pure, so it is unit-tested; the platform-admin page only displays it.

export type PilotReview = {
  period: { from: string; to: string };
  households: { flats: number; joined: number; active_7d: number };
  dues: { invoices: number; paid: number; paid_on_time: number };
  complaints: { raised: number; fixed: number; median_days_to_fix: number | null; fixed_with_after_photo: number };
  baseline: { invoices_raised: number; paid_by_due_date: number; complaints_raised: number | null; median_days_to_fix: number | null; period_start: string; period_end: string; source: string } | null;
};

export type Metric = { key: string; label: string; value: string; target: string; baseline: string | null; verdict: "met" | "short" | "unknown" };

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);
const show = (n: number | null, unit = "%") => (n === null ? "no data yet" : `${n}${unit}`);

/** The success metrics from the PRD that the database can answer today. */
export function buildMetrics(r: PilotReview): Metric[] {
  const joined = pct(r.households.joined, r.households.flats);
  const active = pct(r.households.active_7d, r.households.flats);
  const onTime = pct(r.dues.paid_on_time, r.dues.invoices);
  const baseOnTime = r.baseline ? pct(r.baseline.paid_by_due_date, r.baseline.invoices_raised) : null;
  const photo = pct(r.complaints.fixed_with_after_photo, r.complaints.fixed);
  const median = r.complaints.median_days_to_fix;
  const baseMedian = r.baseline?.median_days_to_fix ?? null;

  const verdict = (ok: boolean | null): Metric["verdict"] => (ok === null ? "unknown" : ok ? "met" : "short");
  return [
    { key: "joined", label: "Flats that have joined", value: show(joined), target: "60% on QR-join day", baseline: null, verdict: verdict(joined === null ? null : joined >= 60) },
    { key: "active", label: "Flats active in the last 7 days", value: show(active), target: "50% weekly", baseline: null, verdict: verdict(active === null ? null : active >= 50) },
    {
      key: "onTime",
      label: "Maintenance paid by its due date",
      value: show(onTime),
      target: baseOnTime === null ? "20 points above the baseline (record one first)" : `${baseOnTime + 20}% (baseline + 20 points)`,
      baseline: baseOnTime === null ? null : `${baseOnTime}%`,
      verdict: verdict(onTime === null || baseOnTime === null ? null : onTime >= baseOnTime + 20),
    },
    {
      key: "median",
      label: "Median days to fix a complaint",
      value: show(median, " days"),
      target: baseMedian === null ? "half the baseline (record one first)" : `${Math.round((baseMedian / 2) * 10) / 10} days (half the baseline)`,
      baseline: baseMedian === null ? null : `${baseMedian} days`,
      verdict: verdict(median === null || baseMedian === null ? null : median <= baseMedian / 2),
    },
    { key: "photo", label: "Fixed complaints with an after photo", value: show(photo), target: "80%", baseline: null, verdict: verdict(photo === null ? null : photo >= 80) },
  ];
}

/** The default period: the last 30 days up to and including `today` (YYYY-MM-DD). */
export function lastThirtyDays(today: string): { from: string; to: string } {
  const to = new Date(`${today}T00:00:00Z`);
  const from = new Date(to.getTime() - 29 * 86_400_000);
  return { from: from.toISOString().slice(0, 10), to: today };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A period from the page's query string, falling back to the last 30 days when it is missing or silly. */
export function periodFrom(query: { from?: string; to?: string }, today: string): { from: string; to: string } {
  const fallback = lastThirtyDays(today);
  if (!query.from || !query.to || !ISO.test(query.from) || !ISO.test(query.to)) return fallback;
  const days = (new Date(`${query.to}T00:00:00Z`).getTime() - new Date(`${query.from}T00:00:00Z`).getTime()) / 86_400_000;
  return Number.isFinite(days) && days >= 0 && days <= 400 ? { from: query.from, to: query.to } : fallback;
}
