import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The nightly money check's door (app/api/jobs/money-check/route.ts): who may call it, and what it does with problems.

const rpc = vi.fn();
const sendEmail = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/notify", () => ({ sendEmail: (...a: unknown[]) => sendEmail(...a) }));

const secret = "s".repeat(40);
const call = async (headers: Record<string, string> = {}) => {
  const { POST } = await import("../app/api/jobs/money-check/route");
  return POST(new Request("https://aangan.example/api/jobs/money-check", { method: "POST", headers }));
};
const env = { ...process.env };
beforeEach(() => {
  vi.resetAllMocks();
  process.env.JOBS_SECRET = secret;
  process.env.PLATFORM_ADMIN_EMAILS = "owner@example.com, second@example.com";
});
afterEach(() => {
  process.env = { ...env };
});

describe("POST /api/jobs/money-check", () => {
  it("is off without a long secret, and refuses a wrong one before touching the database", async () => {
    delete process.env.JOBS_SECRET;
    expect((await call({ authorization: `Bearer ${secret}` })).status).toBe(503);
    process.env.JOBS_SECRET = secret;
    expect((await call()).status).toBe(401);
    expect((await call({ authorization: "Bearer nope" })).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers 200 and sends nothing when the books add up", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const res = await call({ authorization: `Bearer ${secret}` });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ problems: 0 });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("answers 500 and emails each platform admin, with counts only, when they don't", async () => {
    rpc.mockResolvedValue({ data: [{ society_id: "a", problem: "ledger_unbalanced" }, { society_id: "a", problem: "invoice_paid_mismatch" }, { society_id: "b", problem: "invoice_paid_mismatch" }], error: null });
    const res = await call({ authorization: `Bearer ${secret}` });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ problems: 3, kinds: { ledger_unbalanced: 1, invoice_paid_mismatch: 2 } });
    expect(sendEmail).toHaveBeenCalledTimes(2);
    const body = sendEmail.mock.calls[0]![2] as string;
    expect(body).toContain("3 problem(s) in 2 society(ies)");
    expect(body).toContain("invoice_paid_mismatch: 2");
  });

  it("answers 500 when the check itself fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect((await call({ authorization: `Bearer ${secret}` })).status).toBe(500);
    log.mockRestore();
  });
});
