import type { MessageKey } from "@/lib/i18n";

export const TRACKER_STEPS: MessageKey[] = ["tracker.reported", "tracker.assigned", "tracker.onTheWay", "tracker.fixed", "tracker.confirm"];

/**
 * Where a complaint is on the tracker, and the one line under it (who, when, what next). `current` is the step
 * being waited for: everything before it is done; 5 means all done.
 */
export function trackerState(opts: {
  status: string;
  staffName: string | null;
  etaAt: string | null;
  fixedByStaff: boolean;
  now?: Date;
}): { current: number; line: MessageKey; vars: { name?: string; time?: string } } {
  const { status, staffName, etaAt, fixedByStaff, now = new Date() } = opts;
  const name = staffName ?? "";
  const time = etaAt
    ? new Date(etaAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })
    : undefined;
  switch (status) {
    case "closed":
      return { current: 5, line: "tracker.closed", vars: {} };
    case "resolved":
      return fixedByStaff && staffName
        ? { current: 4, line: "tracker.fixedBy", vars: { name } }
        : { current: 4, line: "tracker.fixedCommittee", vars: {} };
    case "in_progress":
      if (etaAt && staffName) {
        const late = new Date(etaAt).getTime() < now.getTime();
        return { current: 3, line: late ? "tracker.late" : "tracker.arriving", vars: { name, time } };
      }
      return staffName ? { current: 3, line: "tracker.working", vars: { name } } : { current: 3, line: "tracker.inProgress", vars: {} };
    case "assigned":
      return staffName ? { current: 2, line: "tracker.assignedTo", vars: { name } } : { current: 1, line: "tracker.waiting", vars: {} };
    default:
      return staffName ? { current: 2, line: "tracker.assignedTo", vars: { name } } : { current: 1, line: "tracker.waiting", vars: {} };
  }
}
