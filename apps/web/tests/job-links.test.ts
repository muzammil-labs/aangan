import { describe, expect, it } from "vitest";
import { hashJobToken, isJobToken, newJobToken, whatsappLink } from "../lib/job-links";
import { JOB_LINK_HEADERS } from "../lib/security-headers";

describe("job link tokens", () => {
  it("are 43 URL-safe characters, different every time, and hash to 64 hex characters", () => {
    const a = newJobToken();
    const b = newJobToken();
    expect(isJobToken(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(hashJobToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashJobToken(a)).toBe(hashJobToken(a));
  });

  it("rejects anything that isn't a token before it reaches the database", () => {
    expect(isJobToken("")).toBe(false);
    expect(isJobToken("short")).toBe(false);
    expect(isJobToken(`${"a".repeat(42)}/`)).toBe(false);
    expect(isJobToken("a".repeat(44))).toBe(false);
  });
});

describe("whatsappLink", () => {
  it("opens the staff member's chat, adding India's code to a 10-digit number", () => {
    expect(whatsappLink("98765 43210", "Job #2")).toBe("https://wa.me/919876543210?text=Job%20%232");
    expect(whatsappLink("+91 98765 43210", "x")).toBe("https://wa.me/919876543210?text=x");
  });

  it("lets WhatsApp ask who to send to when there's no usable number", () => {
    expect(whatsappLink(null, "Hi & bye")).toBe("https://wa.me/?text=Hi%20%26%20bye");
    expect(whatsappLink("123", "x")).toBe("https://wa.me/?text=x");
  });
});

describe("job link headers", () => {
  it("keep the token out of referrers, caches and search engines", () => {
    const h = Object.fromEntries(JOB_LINK_HEADERS.map((x) => [x.key, x.value]));
    expect(h["Referrer-Policy"]).toBe("no-referrer");
    expect(h["Cache-Control"]).toContain("no-store");
    expect(h["X-Robots-Tag"]).toContain("noindex");
  });
});
