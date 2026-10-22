import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildEnvelope, parseDsn, reportError, scrub } from "@/lib/error-report";

// Error monitoring (lib/error-report.ts): off without a good DSN, and nothing personal in what it sends.

const DSN = "https://abc123@o1.ingest.sentry.io/456";

describe("parseDsn", () => {
  it("reads a Sentry DSN", () => {
    expect(parseDsn(DSN)).toEqual({ key: "abc123", host: "o1.ingest.sentry.io", projectId: "456" });
  });
  it("returns null for anything else, so a typo switches reporting off instead of breaking the app", () => {
    for (const bad of [undefined, "", "not a url", "http://abc@o1.ingest.sentry.io/456", "https://o1.ingest.sentry.io/456", "https://abc@o1.ingest.sentry.io/x"]) {
      expect(parseDsn(bad)).toBeNull();
    }
  });
});

describe("scrub", () => {
  it("blanks emails, phone-like and long numbers, and query strings", () => {
    expect(scrub("failed for ravi@example.com")).toBe("failed for [email]");
    expect(scrub("call +91 98480 11111 now")).toBe("call [number] now");
    expect(scrub("UTR 432112345678 not found")).toBe("UTR [number] not found");
    expect(scrub("GET /dues/pay?utr=4321&amount=2750 failed")).toBe("GET /dues/pay failed");
  });
  it("keeps ordinary words and short numbers", () => {
    expect(scrub("Complaint 12 could not be saved")).toBe("Complaint 12 could not be saved");
  });
  it("cuts very long messages", () => {
    expect(scrub("x".repeat(2000)).length).toBe(500);
  });
});

describe("buildEnvelope", () => {
  it("makes three JSON lines, with a scrubbed message and only the route, digest and kind as extras", () => {
    const dsn = parseDsn(DSN)!;
    const env = buildEnvelope(dsn, new TypeError("bad value for ravi@example.com"), { source: "server", route: "/app/dues?x=1", digest: "d1", kind: "render" }, new Date("2026-10-22T00:00:00Z"));
    const [header, item, payload] = env.split("\n").map((l) => JSON.parse(l));
    expect(header.sent_at).toBe("2026-10-22T00:00:00.000Z");
    expect(item).toEqual({ type: "event" });
    expect(payload.exception.values[0]).toEqual({ type: "TypeError", value: "bad value for [email]" });
    expect(payload.tags).toEqual({ source: "server", route: "/app/dues", digest: "d1", kind: "render" });
    expect(Object.keys(payload).sort()).toEqual(["environment", "event_id", "exception", "level", "platform", "tags", "timestamp"]);
    expect(env).not.toContain("ravi@example.com");
  });
});

describe("reportError", () => {
  const env = { ...process.env };
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  it("does nothing, and makes no request, without a DSN", async () => {
    delete process.env.SENTRY_DSN;
    expect(await reportError(new Error("x"), { source: "server" })).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the envelope to the project's endpoint", async () => {
    process.env.SENTRY_DSN = DSN;
    fetchMock.mockResolvedValue({ ok: true });
    expect(await reportError(new Error("x"), { source: "server" })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://o1.ingest.sentry.io/api/456/envelope/?sentry_version=7&sentry_key=abc123");
    expect(init.method).toBe("POST");
  });

  it("never throws when the request fails", async () => {
    process.env.SENTRY_DSN = DSN;
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await reportError(new Error("x"), { source: "server" })).toBe(false);
  });
});
