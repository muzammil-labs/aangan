import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Delivery from the outbox (lib/outbox.ts) and the hourly job's door (app/api/jobs/notify/route.ts). The database and
// the mail service are replaced, so these prove the orchestration: when nothing is sent, what is recorded, and who
// may start a run.

const rpc = vi.fn();
const createAdminClient = vi.fn(() => ({ rpc }));
const sendEmail = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));
vi.mock("@/lib/notify", () => ({ sendEmail: (...a: unknown[]) => sendEmail(...a) }));

const item = (id: string, person: string, over: Record<string, unknown> = {}) => ({
  id,
  profile_id: person,
  email: `${person}@example.com`,
  full_name: person,
  preferred_lang: "en",
  society_name: "Lakeview Residency",
  kind: "ticket_update",
  title: `Update ${id}`,
  body: null,
  link: "/complaints/1",
  urgent: false,
  created_at: "2026-10-21T09:00:00Z",
  ...over,
});

const env = { ...process.env };
beforeEach(() => {
  vi.resetAllMocks();
  createAdminClient.mockImplementation(() => ({ rpc }));
  process.env.RESEND_API_KEY = "re_test";
  process.env.APP_URL = "https://aangan.example";
});
afterEach(() => {
  process.env = { ...env };
});

describe("deliverEmails", () => {
  it("does nothing, and touches nothing, until RESEND_API_KEY is set", async () => {
    delete process.env.RESEND_API_KEY;
    const { deliverEmails } = await import("../lib/outbox");
    expect(await deliverEmails()).toEqual({ sent: 0, failed: 0 });
    expect(createAdminClient).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("sends one email per person and records every item as sent", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "claim_email_batch"
        ? { data: [item("a", "asha"), item("b", "asha"), item("c", "ravi")], error: null }
        : { data: null, error: null },
    );
    sendEmail.mockResolvedValue(true);
    const { deliverEmails } = await import("../lib/outbox");

    expect(await deliverEmails({ societyId: "soc-1", limit: 50 })).toEqual({ sent: 3, failed: 0 });
    expect(rpc).toHaveBeenCalledWith("claim_email_batch", { p_limit: 50, p_society: "soc-1" });
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(sendEmail.mock.calls.map((c) => c[0]).sort()).toEqual(["asha@example.com", "ravi@example.com"]);
    expect(rpc).toHaveBeenLastCalledWith("finish_email_batch", { p_sent: ["a", "b", "c"], p_failed: [] });
  });

  it("records the people whose email didn't go as failed, and the rest as sent", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "claim_email_batch" ? { data: [item("a", "asha"), item("c", "ravi")], error: null } : { data: null, error: null },
    );
    sendEmail.mockImplementation(async (to: string) => to === "asha@example.com");
    const { deliverEmails } = await import("../lib/outbox");

    expect(await deliverEmails()).toEqual({ sent: 1, failed: 1 });
    expect(rpc).toHaveBeenLastCalledWith("finish_email_batch", { p_sent: ["a"], p_failed: ["c"] });
  });

  it("claims for every society when none is given", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const { deliverEmails } = await import("../lib/outbox");
    await deliverEmails();
    expect(rpc).toHaveBeenCalledWith("claim_email_batch", { p_limit: 200, p_society: null });
  });

  it("sends nothing if the claim fails, and doesn't throw", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deliverEmails } = await import("../lib/outbox");
    expect(await deliverEmails()).toEqual({ sent: 0, failed: 0 });
    expect(sendEmail).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("doesn't throw when the service-role key is missing", async () => {
    createAdminClient.mockImplementation(() => {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY isn't configured.");
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deliverEmails } = await import("../lib/outbox");
    expect(await deliverEmails()).toEqual({ sent: 0, failed: 0 });
    log.mockRestore();
  });

  it("tries again once if recording the outcome fails, so people aren't emailed twice", async () => {
    let finishCalls = 0;
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_email_batch") return { data: [item("a", "asha")], error: null };
      finishCalls += 1;
      return { data: null, error: finishCalls === 1 ? { message: "timeout" } : null };
    });
    sendEmail.mockResolvedValue(true);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deliverEmails } = await import("../lib/outbox");

    expect(await deliverEmails()).toEqual({ sent: 1, failed: 0 });
    expect(finishCalls).toBe(2);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("says so loudly if recording the outcome fails twice", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "claim_email_batch" ? { data: [item("a", "asha")], error: null } : { data: null, error: { message: "down" } },
    );
    sendEmail.mockResolvedValue(true);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deliverEmails } = await import("../lib/outbox");

    await deliverEmails();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("may be sent again"), "down");
    log.mockRestore();
  });
});

describe("POST /api/jobs/notify", () => {
  const secret = "s".repeat(40);
  const call = async (headers: Record<string, string> = {}) => {
    const { POST } = await import("../app/api/jobs/notify/route");
    return POST(new Request("https://aangan.example/api/jobs/notify", { method: "POST", headers }));
  };

  it("is switched off until JOBS_SECRET is set, and refuses a short one", async () => {
    delete process.env.JOBS_SECRET;
    expect((await call({ authorization: `Bearer ${secret}` })).status).toBe(503);
    process.env.JOBS_SECRET = "too-short";
    expect((await call({ authorization: "Bearer too-short" })).status).toBe(503);
  });

  it("refuses a missing or wrong secret and sends nothing", async () => {
    process.env.JOBS_SECRET = secret;
    expect((await call()).status).toBe(401);
    expect((await call({ authorization: "Bearer wrong" })).status).toBe(401);
    expect((await call({ authorization: secret })).status).toBe(401);
    expect((await call({ authorization: `Bearer ${"x".repeat(40)}` })).status).toBe(401);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("runs a delivery for the right secret and reports the counts", async () => {
    process.env.JOBS_SECRET = secret;
    rpc.mockImplementation(async (name: string) => (name === "claim_email_batch" ? { data: [item("a", "asha")], error: null } : { data: null, error: null }));
    sendEmail.mockResolvedValue(true);
    const res = await call({ authorization: `Bearer ${secret}` });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: { sent: 1, failed: 0 }, push: { sent: 0, failed: 0 } });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(rpc).toHaveBeenCalledWith("claim_email_batch", { p_limit: 400, p_society: null });
  });
});
