import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The export's door (app/(app)/committee/export/route.ts): who may download, and that it reads with the person's
// own access, page by page in a fixed order, checks it read everything, and records the download. The zip is streamed:
// pages after the first are read as the body is consumed, so tests that look at them read the body.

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
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
  });

  it("streams a zip that the real unzip tool accepts: README first, one compressed CSV per table, rupees beside paise", async () => {
    can.mockReturnValue(true);
    range.mockImplementation(async (start: number) => ({ data: start === 0 ? [{ id: "a", amount_paise: 100 }] : [], error: null, count: 1 }));
    const res = await get();
    const dir = mkdtempSync(join(tmpdir(), "export-route-"));
    const path = join(dir, "x.zip");
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
    expect(execFileSync("unzip", ["-tq", path]).toString()).toMatch(/No errors detected/);
    const names = execFileSync("unzip", ["-Z1", path]).toString().trim().split("\n");
    expect(names[0]).toBe("README.txt");
    expect(names).toContain("payments.csv");
    execFileSync("unzip", ["-q", path, "-d", join(dir, "o")]);
    expect(readFileSync(join(dir, "o", "payments.csv"), "utf8")).toContain("a,100,1.00");
    expect(readFileSync(join(dir, "o", "README.txt"), "utf8")).toMatch(/payments\.csv {2}1 row\r?\n/);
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
    const res = await get();
    await res.arrayBuffer(); // later pages are read as the download is consumed
    expect(range).toHaveBeenCalledWith(1000, 1999);
    expect(select.mock.calls.some((c) => c[1] === undefined)).toBe(true); // later pages don't ask for a count again
  });

  it("ends the download as a failure, not as a complete-looking file, if rows change while it is being read", async () => {
    can.mockReturnValue(true);
    const page = Array.from({ length: 1000 }, (_, i) => ({ id: String(i) }));
    // The first page says 1,500 rows exist; only 1 more turns up.
    range.mockImplementation(async (start: number) => ({ data: start === 0 ? page : [{ id: "last" }], error: null, count: 1500 }));
    const res = await get();
    expect(res.status).toBe(200); // the audit entry was already written and the download started
    await expect(res.arrayBuffer()).rejects.toThrow();
    expect(console.error).toHaveBeenCalledWith("[export] stopped part-way:", expect.stringContaining("row count changed"));
  });

  it("ends the download as a failure if a later page can't be read", async () => {
    can.mockReturnValue(true);
    const page = Array.from({ length: 1000 }, (_, i) => ({ id: String(i) }));
    range.mockImplementation(async (start: number) =>
      start === 0 ? { data: page, error: null, count: 1500 } : { data: null, error: { code: "08006", message: "connection failure" }, count: null });
    const res = await get();
    await expect(res.arrayBuffer()).rejects.toThrow();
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
