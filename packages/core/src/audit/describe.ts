import { formatRupees } from "../money";

export interface AuditEntry {
  entity: string;
  action: string; // insert | update | delete
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const rupees = (v: unknown) => (typeof v === "number" || typeof v === "string" ? formatRupees(Number(v)) : "");
const VERB: Record<string, string> = { insert: "added", update: "updated", delete: "removed" };
const METHOD: Record<string, string> = { cash: "Cash", cheque: "Cheque", bank_transfer: "Bank transfer", upi: "UPI" };
const ROLE: Record<string, string> = {
  president: "President", secretary: "Secretary", treasurer: "Treasurer", committee_member: "Committee member",
  facility_manager: "Facility manager", auditor: "Auditor", resident: "Resident",
};

/** A plain-English line for one audit-log row, for the committee's Activity page. Never throws on unexpected data. */
export function describeAudit(e: AuditEntry): { text: string; detail?: string } {
  const a = e.after ?? {};
  const b = e.before ?? {};
  const changed = (k: string) => JSON.stringify(a[k]) !== JSON.stringify(b[k]);

  switch (e.entity) {
    case "memberships":
      if (e.action === "insert") return { text: str(a.status) === "active" ? "A member joined" : "A join request was made" };
      if (e.action === "update" && changed("status")) {
        if (str(b.status) === "pending" && str(a.status) === "active") return { text: "A join request was approved" };
        if (str(a.status) === "rejected") return { text: "A join request was rejected" };
        return { text: `Membership changed from ${str(b.status)} to ${str(a.status)}` };
      }
      return { text: e.action === "delete" ? "A membership was deleted" : "A membership was updated" };
    case "membership_roles": {
      const role = ROLE[str(a.role) || str(b.role)] ?? "a role";
      return { text: e.action === "delete" ? `Role removed: ${role}` : `Role granted: ${role}` };
    }
    case "societies":
      if (changed("upi_id")) return { text: "The society's UPI ID was changed", detail: str(a.upi_id) || undefined };
      if (changed("invite_code")) return { text: "The invite link was renewed" };
      return { text: "Society details were updated" };
    case "billing_rules":
      if (e.action === "insert") return { text: `Billing rule added: ${str(a.name)}`, detail: rupees(a.amount_paise) };
      if (changed("active")) return { text: `Billing rule ${a.active ? "restarted" : "stopped"}: ${str(a.name)}` };
      return { text: `Billing rule changed: ${str(a.name)}` };
    case "payments":
      return { text: `Payment recorded · receipt ${str(a.receipt_number)}`, detail: `${rupees(a.amount_paise)} by ${METHOD[str(a.method)] ?? str(a.method)}` };
    case "expenses":
      if (e.action === "insert") return { text: `Expense recorded: ${str(a.description)}`, detail: rupees(a.amount_paise) };
      if (changed("status")) return { text: `Expense ${str(a.status)}: ${str(a.description)}`, detail: rupees(a.amount_paise) };
      return { text: `Expense updated: ${str(a.description)}` };
    case "offline_payments":
      if (e.action === "insert") return { text: `${METHOD[str(a.method)] ?? "Offline"} payment recorded, waiting for a second confirmation`, detail: rupees(a.amount_paise) };
      return { text: `${METHOD[str(a.method)] ?? "Offline"} payment ${str(a.status)}`, detail: rupees(a.amount_paise) };
    case "documents":
      if (e.action === "insert") return { text: `Document added: ${str(a.title)}` };
      if (changed("deleted_at") && a.deleted_at) return { text: `Document removed: ${str(a.title)}` };
      return { text: `Document updated: ${str(a.title)}` };
    default:
      return { text: `${e.entity.replace(/_/g, " ")} ${VERB[e.action] ?? e.action}` };
  }
}
