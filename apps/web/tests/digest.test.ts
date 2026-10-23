import { describe, expect, it } from "vitest";
import { buildEmails, type OutboxItem } from "../lib/digest";

const abs = (p: string) => `https://aangan.example${p}`;
const item = (over: Partial<OutboxItem>): OutboxItem => ({
  id: "i1",
  profile_id: "p1",
  email: "ravi@example.com",
  full_name: "Ravi",
  preferred_lang: "en",
  society_name: "Lakeview Residency",
  kind: "ticket_update",
  title: "Complaint #2: Suresh is on the way",
  body: "Arriving by 6:30 PM.",
  link: "/complaints/abc",
  urgent: false,
  created_at: "2026-10-21T05:00:00Z",
  ...over,
});

describe("buildEmails", () => {
  it("sends one item as a plain email titled with the society, with a link and a way to change settings", () => {
    const [e] = buildEmails([item({})], abs);
    expect(e).toMatchObject({ to: "ravi@example.com", subject: "Lakeview Residency: Complaint #2: Suresh is on the way", ids: ["i1"] });
    expect(e!.text).toContain("Arriving by 6:30 PM.");
    expect(e!.text).toContain("Open in Aangan: https://aangan.example/complaints/abc");
    expect(e!.text).toContain("https://aangan.example/account#email");
  });

  it("groups several items for one person into one email, urgent first", () => {
    const emails = buildEmails(
      [
        item({ id: "a", title: "Poll", created_at: "2026-10-21T04:00:00Z" }),
        item({ id: "b", title: "Lift shut today", urgent: true, created_at: "2026-10-21T05:00:00Z" }),
        item({ id: "c", profile_id: "p2", email: "asha@example.com", title: "Payment received" }),
      ],
      abs,
    );
    expect(emails).toHaveLength(2);
    const ravi = emails.find((e) => e.to === "ravi@example.com")!;
    expect(ravi.subject).toBe("2 updates from Lakeview Residency");
    expect(ravi.ids).toEqual(["b", "a"]);
    expect(ravi.text.indexOf("• Lift shut today")).toBeLessThan(ravi.text.indexOf("• Poll"));
  });

  it("writes in the person's language", () => {
    const [e] = buildEmails([item({ preferred_lang: "te" }), item({ id: "i2", preferred_lang: "te" })], abs);
    expect(e!.subject).toBe("Lakeview Residency నుండి 2 అప్‌డేట్‌లు");
  });
});
