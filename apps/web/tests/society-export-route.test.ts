import { beforeEach, describe, expect, it, vi } from "vitest";

// The export's door (app/(app)/committee/export/route.ts): who may download, and that it reads with the person's
// own access, page by page, and records the download.

const can = vi.fn();
const rpc = vi.fn();
const range = vi.fn();
const allow = vi.fn();
const from = vi.fn(() => ({ select: () => ({ eq: () => ({ range }) }) }));
vi.mock("@/lib/committee", () => ({
  requireCommittee: async () => ({ supabase: { from, rpc }, user: { id: "u1" }, society: { id: "s1", name: "Lakeview Residency" }, can }),
}));
vi.mock("@/lib/rate-limit", () => ({ allow: (...a: unknown[]) => allow(...a), limitKey: (...p: string[]) => p.join("|") }));

beforeEach(() => {
  vi.clearAllMocks();
  allow.mockResolvedValue(true);
  rpc.mockResolvedValue({ error: null });
  range.mockResolvedValue({ data: [], error: null });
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

  it("pages past 1,000 rows", async () => {
    can.mockReturnValue(true);
    const page = Array.from({ length: 1000 }, (_, i) => ({ id: String(i) }));
    range.mockImplementation(async (start: number) => ({ data: start === 0 ? page : [{ id: "last" }], error: null }));
    await get();
    expect(range).toHaveBeenCalledWith(1000, 1999);
  });

  it("stops after a few downloads an hour, and fails cleanly if a table can't be read", async () => {
    can.mockReturnValue(true);
    allow.mockResolvedValueOnce(false);
    expect((await get()).status).toBe(429);
    range.mockResolvedValueOnce({ data: null, error: { message: "denied" } });
    expect((await get()).status).toBe(500);
  });
});
