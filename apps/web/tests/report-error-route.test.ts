import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The browser-error door (app/api/report-error/route.ts): always 204, forwards a tiny scrubbed report, ignores abuse.

const reportError = vi.fn();
const allow = vi.fn();
vi.mock("@/lib/error-report", () => ({ reportError: (...a: unknown[]) => reportError(...a) }));
vi.mock("@/lib/rate-limit", () => ({ allow: (...a: unknown[]) => allow(...a), clientAddress: async () => "203.0.113.9", limitKey: (...p: string[]) => p.join("|") }));

const post = async (body: string) => {
  const { POST } = await import("../app/api/report-error/route");
  return POST(new Request("https://aangan.example/api/report-error", { method: "POST", body }));
};
const env = { ...process.env };
beforeEach(() => {
  vi.resetAllMocks();
  allow.mockResolvedValue(true);
  process.env.SENTRY_DSN = "https://abc@o1.ingest.sentry.io/1";
});
afterEach(() => {
  process.env = { ...env };
});

describe("POST /api/report-error", () => {
  it("forwards the message and the path without its query string", async () => {
    expect((await post(JSON.stringify({ message: "boom", path: "/dues?x=1" }))).status).toBe(204);
    expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ message: "boom" }), { source: "browser", route: "/dues", kind: "boundary" });
  });

  it("does nothing without a DSN", async () => {
    delete process.env.SENTRY_DSN;
    expect((await post(JSON.stringify({ message: "boom" }))).status).toBe(204);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("drops oversized, malformed and over-limit reports, still answering 204", async () => {
    expect((await post("x".repeat(3000))).status).toBe(204);
    expect((await post("{not json")).status).toBe(204);
    allow.mockResolvedValue(false);
    expect((await post(JSON.stringify({ message: "boom" }))).status).toBe(204);
    expect(reportError).not.toHaveBeenCalled();
  });
});
