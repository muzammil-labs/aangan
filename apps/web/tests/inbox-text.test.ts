import { describe, expect, it } from "vitest";
import { buildEmails } from "@/lib/digest";
import { createT } from "@/lib/i18n";
import { inboxText } from "@/lib/inbox-text";

const base = { title: "₹2,750 maintenance due on 10 Oct", body: "Pay by UPI from Dues in Aangan." };
const msg = { key: "inboxMsg.dues.dueSoon", vars: { amount_paise: 275000, date: "2026-10-10" } };

describe("inboxText", () => {
  it("words a dues reminder in English and in Telugu from the key and values", () => {
    const en = inboxText({ ...base, msg }, createT("en"), "en");
    expect(en.title).toContain("2,750");
    expect(en.title).toContain("10 Oct");
    const te = inboxText({ ...base, msg }, createT("te"), "te");
    expect(te.title).toContain("మెయింటెనెన్స్");
    expect(te.title).not.toBe(en.title);
    expect(te.body).toContain("UPI");
  });

  it("falls back to the stored English when there is no msg, an unknown key, or bad values", () => {
    const t = createT("te");
    expect(inboxText(base, t, "te")).toEqual(base);
    expect(inboxText({ ...base, msg: { key: "inboxMsg.nope.x" } }, t, "te")).toEqual(base);
    expect(inboxText({ ...base, msg: { key: "dues.toPay" } }, t, "te")).toEqual(base);
    expect(inboxText({ ...base, msg: { ...msg, vars: { amount_paise: "lots", date: "2026-10-10" } } }, t, "te")).toEqual(base);
    expect(inboxText({ ...base, msg: { ...msg, vars: { amount_paise: 100, date: "tomorrow" } } }, t, "te")).toEqual(base);
  });
});

describe("complaint and payment notifications (0029)", () => {
  const te = createT("te");
  it("words a staff visit in Telugu, with the arrival time as its body", () => {
    const r = inboxText({ title: "Complaint #12: Ramesh is on the way", body: "Arriving by 04:30 PM.", msg: { key: "inboxMsg.ticket.onTheWay", vars: { number: "12", staff: "Ramesh", time: "04:30 PM" } } }, te, "te");
    expect(r.title).toBe("ఫిర్యాదు #12: Ramesh వస్తున్నారు");
    expect(r.body).toContain("04:30 PM");
  });

  it("keeps the committee's own words as the body when the message has none of its own", () => {
    const r = inboxText({ title: "Payment not found: UTR 432112345678", body: "No such credit on 19 Oct", msg: { key: "inboxMsg.payment.rejected", vars: { utr: "432112345678" } } }, te, "te");
    expect(r.title).toContain("432112345678");
    expect(r.title).not.toContain("Payment");
    expect(r.body).toBe("No such credit on 19 Oct");
  });

  it("falls back to the stored English when a value the wording needs is missing", () => {
    const item = { title: "Complaint #12: assigned to Ramesh", body: null, msg: { key: "inboxMsg.ticket.assigned", vars: { number: "12" } } };
    expect(inboxText(item, te, "te")).toEqual({ title: "Complaint #12: assigned to Ramesh", body: null });
  });

  it("drops a body whose value is missing, rather than show a placeholder", () => {
    const r = inboxText({ title: "Complaint #3: Ramesh is on the way", body: null, msg: { key: "inboxMsg.ticket.onTheWay", vars: { number: "3", staff: "Ramesh" } } }, te, "te");
    expect(r.title).toContain("Ramesh");
    expect(r.body).toBeNull();
  });
});

describe("committee reminders (0030)", () => {
  it("words a contract ending and a report month for the reader", () => {
    const te = createT("te");
    const c = inboxText({ title: "x", body: null, msg: { key: "inboxMsg.contract.ending", vars: { vendor: "Otis Lifts", days: 7, date: "2026-11-20" } } }, te, "te");
    expect(c.title).toContain("Otis Lifts");
    expect(c.title).toContain("7");
    const r = inboxText({ title: "x", body: null, msg: { key: "inboxMsg.report.ready", vars: { month: "2026-10-01" } } }, createT("en"), "en");
    expect(r.title).toBe("Your October 2026 report is ready");
  });
});

describe("email digest language", () => {
  const item = (lang: string | null) => ({
    id: "1", profile_id: "p", email: "a@b.in", full_name: null, preferred_lang: lang, society_name: "Aangan Heights",
    kind: "dues_due_soon", title: base.title, body: base.body, link: "/dues", urgent: false, created_at: "2026-10-07T00:00:00Z", msg,
  });
  it("uses the reader's language for a reminder", () => {
    const [te] = buildEmails([item("te")], (p) => `https://x.in${p}`);
    expect(te!.subject).toContain("మెయింటెనెన్స్");
    const [en] = buildEmails([item("en")], (p) => `https://x.in${p}`);
    expect(en!.subject).toContain("maintenance due");
  });
});
