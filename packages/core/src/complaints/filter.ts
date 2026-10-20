// Search and status filters for a list of complaints (the Complaints page and its CSV export use the same rules).

export const COMPLAINT_FILTERS = ["all", "open", "overdue", "fixed", "closed"] as const;
export type ComplaintFilter = (typeof COMPLAINT_FILTERS)[number];

export interface FilterableComplaint {
  number: number;
  title: string;
  status: string;
  sla_due_at: string | null;
  /** "Common area" or "Flat B-304", as shown in the list. */
  place: string;
}

const FIXING = ["open", "assigned", "in_progress"];

export function isOverdue(c: Pick<FilterableComplaint, "status" | "sla_due_at">, now: Date): boolean {
  return FIXING.includes(c.status) && !!c.sla_due_at && new Date(c.sla_due_at).getTime() < now.getTime();
}

export function matchesFilter(c: FilterableComplaint, filter: ComplaintFilter, now: Date): boolean {
  switch (filter) {
    case "open":
      return FIXING.includes(c.status);
    case "overdue":
      return isOverdue(c, now);
    case "fixed":
      return c.status === "resolved";
    case "closed":
      return c.status === "closed";
    default:
      return true;
  }
}

/** Case-insensitive match on the number ("12" or "#12"), the title or the place. */
export function matchesSearch(c: FilterableComplaint, q: string): boolean {
  const term = q.trim().toLowerCase().replace(/^#/, "");
  if (!term) return true;
  if (/^\d+$/.test(term)) return String(c.number) === term || c.title.toLowerCase().includes(term);
  return c.title.toLowerCase().includes(term) || c.place.toLowerCase().includes(term);
}

export function parseFilter(v: unknown): ComplaintFilter {
  return (COMPLAINT_FILTERS as readonly string[]).includes(v as string) ? (v as ComplaintFilter) : "all";
}

/** The matching complaints, plus how many each filter would show for the current search (for the chips). */
export function filterComplaints<T extends FilterableComplaint>(rows: T[], opts: { q?: string; filter?: ComplaintFilter; now: Date }) {
  const searched = rows.filter((c) => matchesSearch(c, opts.q ?? ""));
  const counts = Object.fromEntries(COMPLAINT_FILTERS.map((f) => [f, searched.filter((c) => matchesFilter(c, f, opts.now)).length])) as Record<ComplaintFilter, number>;
  return { rows: searched.filter((c) => matchesFilter(c, opts.filter ?? "all", opts.now)), counts };
}
