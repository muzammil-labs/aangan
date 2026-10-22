import { beforeEach, describe, expect, it, vi } from "vitest";

// The export's door (app/(app)/committee/export/route.ts): who may download, and that it reads with the person's
// own access, page by page in a fixed order, checks it read everything, and records the download.

const can = vi.fn();
const rpc = vi.fn();
const range = vi.fn();
const order = vi.fn();
const select = vi.fn();
const allow = vi.fn();
const builder = () => {
  const b = { order: (...a: unknown[]) => (order(...a), b), range };
  return b;
};
const from = vi.fn(() => ({ select: (...a: unknown[]) => (select(...a), { eq: () => builder() }) }));
vi.mock("@/lib/committee", () => ({
  requireCommittee: async () => ({ supabase: { from, rpc }, user: { id: "u1" }, society: { id: "s1", name: "Lakeview Residency" }, can }),
}));
vi.mock("@/lib/rate-limit", () => ({ allow: (...a: unknown[]) => allow(...a), limitKey: (...p: string[]) => p.join("|") }));

beforeEach(() => {
  vi.clearAllMocks();
  allow.mockResolvedValue(true);
  rpc.mockResolvedValue({ error: null });
  range.mockResolvedValue({ data: [], error: null, count: 0 });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const get = async () => (await import("../app/(app)/committee/export/route")).GET();

describe("GET /committee/export", () => {
  it("refuses committee members who don't manage the society or billing", async () => {
    can.mockReturnValue(false);
    expect((await get()).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });

  it("gives a zip, reads every table with the person's own client, and records the download", async () => {
    can.mockImplementation((p: string) => p === "billing.manage");
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toMatch(/aangan-lakeview-residency-\d{4}-\d{2}-\d{2}\.zip/);
    expect(from).toHaveBeenCalledWith("ledger_entries");
    expect(rpc).toHaveBeenCalledWith("record_society_export", expect.objectContaining({ p_society: "s1" }));
  });

  it("reads every table in primary-key order, and asks for the exact row count on the first page", async () => {
    can.mockReturnValue(true);
    await get();
    const orders = order.mock.calls.map((c) => c[0]);
    expect(orders).toContain("id");
    expect(orders).toContain("payment_id"); // payment_allocations: payment_id, invoice_id
    expect(orders).toContain("invoice_id");
    expect(orders).toContain("poll_id"); // poll_votes: poll_id, unit_id
    expect(orders).toContain("unit_id");
    expect(select.mock.calls.every((c) => c[1]?.count === "exact")).toBe(true);
  });

  it("pages past 1,000 rows", async () => {
    can.mockReturnValue(true);
    const page = Array.from({ length: 1000 }, (_, i) => ({ id: String(i) }));
    range.mockImplementation(async (start: number) => ({ data: start === 0 ? page : [{ id: "last" }], error: null, count: 1001 }));
    await get();
    expect(range).toHaveBeenCalledWith(1000, 1999);
    expect(select.mock.calls.some((c) => c[1] === undefined)).toBe(true); // later pages don't ask for a count again
  });

  it("fails loudly, with no zip, when what was read doesn't match the row count", async () => {
    can.mockReturnValue(true);
    range.mockResolvedValue({ data: [{ id: "a" }], error: null, count: 5 });
    const res = await get();
    expect(res.status).toBe(500);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says so, instead of failing at download, when the society is too large for one file", async () => {
    can.mockReturnValue(true);
    const page = Array.from({ length: 1000 }, (_, i) => ({ id: String(i) }));
    range.mockResolvedValue({ data: page, error: null, count: 999_999 });
    const res = await get();
    expect(res.status).toBe(413);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops after a few downloads an hour, and fails cleanly if a table can't be read", async () => {
    can.mockReturnValue(true);
    allow.mockResolvedValueOnce(false);
    expect((await get()).status).toBe(429);
    range.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "denied" }, count: null });
    expect((await get()).status).toBe(500);
  });

  it("answers 403 only for a permission error from the audit step, and 500 for anything else", async () => {
    can.mockReturnValue(true);
    rpc.mockResolvedValueOnce({ error: { code: "42501", message: "not_allowed" } });
    expect((await get()).status).toBe(403);
    rpc.mockResolvedValueOnce({ error: { code: "08006", message: "connection failure" } });
    expect((await get()).status).toBe(500);
  });
});
