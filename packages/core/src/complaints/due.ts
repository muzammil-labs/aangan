// When a complaint should be fixed, in words residents and the committee both understand.
// The due time itself is set by the database from the category's target hours (ticket_categories.sla_hours).

export type DueState = "done" | "overdue" | "due_soon" | "on_track";

const IST = "Asia/Kolkata";
const DONE = new Set(["resolved", "closed"]);

function dayKey(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: IST });
}

function time(d: Date): string {
  return d.toLocaleTimeString("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap])\.?m\.?/i, " $1m").toLowerCase();
}

function span(ms: number): string {
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return "less than an hour";
  if (h < 48) return `${h} hour${h === 1 ? "" : "s"}`;
  return `${Math.round(h / 24)} days`;
}

/**
 * dueStatus("2026-10-23T12:00:00Z", "assigned", now) → { state: "on_track", label: "Expected by Fri, 23 Oct" }.
 * "due_soon" means within the next 6 hours, so the committee can act before it's late.
 */
export function dueStatus(dueAt: string | Date | null | undefined, status: string, now: Date = new Date()): { state: DueState; label: string } {
  if (DONE.has(status)) return { state: "done", label: status === "closed" ? "Closed" : "Fixed" };
  if (!dueAt) return { state: "on_track", label: "" };
  const due = new Date(dueAt);
  const ms = due.getTime() - now.getTime();
  if (ms < 0) return { state: "overdue", label: `Overdue by ${span(-ms)}` };

  const state: DueState = ms <= 6 * 3_600_000 ? "due_soon" : "on_track";
  if (dayKey(due) === dayKey(now)) return { state, label: `Due today, ${time(due)}` };
  if (dayKey(due) === dayKey(new Date(now.getTime() + 86_400_000))) return { state, label: `Due tomorrow, ${time(due)}` };
  const date = due.toLocaleDateString("en-IN", { timeZone: IST, weekday: "short", day: "numeric", month: "short" });
  return { state, label: `Expected by ${date}` };
}

export const PRIORITY_LABELS: Record<string, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };
