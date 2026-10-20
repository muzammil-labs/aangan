import { describe, expect, it } from "vitest";
import { describeAudit } from "../src/audit/describe";

const row = (entity: string, action: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null) => ({ entity, action, before, after });

describe("describeAudit", () => {
  it("describes money events with amounts", () => {
    expect(describeAudit(row("payments", "insert", null, { receipt_number: "RCPT-000007", amount_paise: 412500, method: "cheque" })))
      .toEqual({ text: "Payment recorded · receipt RCPT-000007", detail: "₹4,125 by Cheque" });
    expect(describeAudit(row("expenses", "update", { status: "pending", description: "Power bill" }, { status: "approved", description: "Power bill", amount_paise: 385000000 })).text)
      .toBe("Expense approved: Power bill");
  });
  it("describes membership and role changes", () => {
    expect(describeAudit(row("memberships", "update", { status: "pending" }, { status: "active" })).text).toBe("A join request was approved");
    expect(describeAudit(row("membership_roles", "insert", null, { role: "treasurer" })).text).toBe("Role granted: Treasurer");
    expect(describeAudit(row("membership_roles", "delete", { role: "secretary" }, null)).text).toBe("Role removed: Secretary");
  });
  it("tells which society setting changed", () => {
    expect(describeAudit(row("societies", "update", { upi_id: "a@okaxis" }, { upi_id: "b@okaxis" }))).toEqual({ text: "The society's UPI ID was changed", detail: "b@okaxis" });
    expect(describeAudit(row("societies", "update", { invite_code: "x" }, { invite_code: "y" })).text).toBe("The invite link was renewed");
  });
  it("describes documents and billing rules", () => {
    expect(describeAudit(row("documents", "update", { deleted_at: null }, { title: "Bylaws", deleted_at: "2026-10-20" })).text).toBe("Document removed: Bylaws");
    expect(describeAudit(row("billing_rules", "update", { active: true }, { active: false, name: "Maintenance" })).text).toBe("Billing rule stopped: Maintenance");
  });
  it("falls back to a readable line for anything unknown and never throws on odd data", () => {
    expect(describeAudit(row("gate_passes", "insert", null, null)).text).toBe("gate passes added");
    expect(() => describeAudit(row("payments", "insert", null, { amount_paise: "not a number" }))).not.toThrow();
  });
});
