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
