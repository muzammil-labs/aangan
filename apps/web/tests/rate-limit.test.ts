import { beforeEach, describe, expect, it, vi } from "vitest";

// lib/rate-limit.ts: says no when the database says no, and fails open (with a log) when the check itself can't run.

const rpc = vi.fn();
const createAdminClient = vi.fn(() => ({ rpc }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));
let forwarded: string | null = "203.0.113.9, 10.0.0.1";
vi.mock("next/headers", () => ({ headers: async () => new Headers(forwarded ? { "x-forwarded-for": forwarded } : {}) }));

beforeEach(() => {
  vi.resetAllMocks();
  createAdminClient.mockImplementation(() => ({ rpc }));
});

describe("allow", () => {
  it("passes the bucket, key, limit and window to the database", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { allow } = await import("../lib/rate-limit");
    expect(await allow("login", "k", 5, 600)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("take_rate_limit", { p_bucket: "login", p_key: "k", p_limit: 5, p_window_seconds: 600 });
  });

  it("says no when the database says no", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { allow } = await import("../lib/rate-limit");
    expect(await allow("login", "k", 5, 600)).toBe(false);
  });

  it("fails open and logs when the check can't run", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { allow } = await import("../lib/rate-limit");
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await allow("login", "k", 5, 600)).toBe(true);
    createAdminClient.mockImplementation(() => {
      throw new Error("no service key");
    });
    expect(await allow("login", "k", 5, 600)).toBe(true);
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});

describe("limitKey and clientAddress", () => {
  it("hashes keys, so an address or email is never stored in clear, and is stable", async () => {
    const { limitKey } = await import("../lib/rate-limit");
    expect(limitKey("a@b.in")).toBe(limitKey("a@b.in"));
    expect(limitKey("a@b.in")).not.toContain("a@b.in");
    expect(limitKey("a", "b")).not.toBe(limitKey("ab"));
  });

  it("reads the first forwarded address", async () => {
    const { clientAddress } = await import("../lib/rate-limit");
    expect(await clientAddress()).toBe("203.0.113.9");
  });

  it("counts per address, and lets a request through when the host gives no address, so strangers never share one counter", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { allowAddress, clientAddress } = await import("../lib/rate-limit");
    expect(await allowAddress("login", 5, 600)).toBe(false);
    expect(rpc).toHaveBeenCalledWith("take_rate_limit", expect.objectContaining({ p_bucket: "login", p_limit: 5 }));
    rpc.mockClear();
    forwarded = null;
    expect(await clientAddress()).toBeNull();
    expect(await allowAddress("login", 5, 600)).toBe(true);
    expect(rpc).not.toHaveBeenCalled();
    forwarded = "203.0.113.9, 10.0.0.1";
  });
});
