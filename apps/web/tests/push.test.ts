import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPushes, type PushItem } from "@/lib/push";

// Web push (lib/push.ts, migration 0028). The payloads are pure; delivery runs with the database and the push
// service replaced, so these prove what is sent, what is recorded, and that gone devices are removed.

const item = (id: string, person: string, over: Partial<PushItem> = {}): PushItem => ({
  id, profile_id: person, preferred_lang: "en", kind: "ticket_update", title: `Update ${id}`, body: "Body", link: "/complaints/1",
  urgent: false, created_at: "2026-10-21T09:00:00Z", ...over,
});

describe("buildPushes", () => {
  it("makes one notification per item, opening the item's page", () => {
    const out = buildPushes([item("a", "asha"), item("b", "ravi")]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ profileId: "asha", ids: ["a"], payload: { title: "Update a", body: "Body", url: "/complaints/1", tag: "a" } });
  });

  it("groups more than three for one person into one summary, in their language", () => {
    const many = ["a", "b", "c", "d"].map((id) => item(id, "lakshmi", { preferred_lang: "te" }));
    const out = buildPushes(many);
    expect(out).toHaveLength(1);
    expect(out[0]!.ids).toEqual(["a", "b", "c", "d"]);
    expect(out[0]!.payload.title).toContain("4");
    expect(out[0]!.payload.title).toContain("ఆంగన్");
    expect(out[0]!.payload.url).toBe("/inbox");
  });

  it("words a dues reminder in Telugu from its key", () => {
    const [p] = buildPushes([item("a", "lakshmi", { preferred_lang: "te", msg: { key: "inboxMsg.dues.dueSoon", vars: { amount_paise: 275000, date: "2026-10-10" } } })]);
    expect(p!.payload.title).toContain("మెయింటెనెన్స్");
  });

  it("only ever opens pages on our own site", () => {
    const urls = buildPushes([item("a", "x", { link: "https://evil.example.com" }), item("b", "y", { link: "//evil.example.com" }), item("c", "z", { link: null })]).map((p) => p.payload.url);
    expect(urls).toEqual(["/inbox", "/inbox", "/inbox"]);
  });
});

const rpc = vi.fn();
const del = vi.fn();
const upd = vi.fn();
const rows = vi.fn();
const sendNotification = vi.fn();
const selectEq = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc,
    from: () => ({
      select: () => ({ in: async () => ({ data: rows() }), eq: (...a: unknown[]) => selectEq(...a) }),
      delete: () => ({ in: async (_c: string, v: string[]) => del(v) }),
      update: () => ({ in: async (_c: string, v: string[]) => upd(v) }),
    }),
  }),
}));
vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification: (...a: unknown[]) => sendNotification(...a) } }));

const env = { ...process.env };
beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "pub";
  process.env.VAPID_PRIVATE_KEY = "priv";
  process.env.APP_URL = "https://aangan.example";
});
afterEach(() => {
  process.env = { ...env };
});

describe("deliverPush", () => {
  it("does nothing until the VAPID keys are set", async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    const { deliverPush } = await import("@/lib/push");
    expect(await deliverPush()).toEqual({ sent: 0, failed: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends to each device, records sent and failed, and removes devices the push service says are gone", async () => {
    rpc.mockImplementation(async (name: string) => (name === "claim_push_batch" ? { data: [item("a", "asha"), item("b", "ravi")], error: null } : { data: null, error: null }));
    rows.mockReturnValue([
      { id: "d1", profile_id: "asha", endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: "k", auth: "a" },
      { id: "d2", profile_id: "ravi", endpoint: "https://fcm.googleapis.com/fcm/send/2", p256dh: "k", auth: "a" },
    ]);
    sendNotification.mockImplementation(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("/2")) throw Object.assign(new Error("gone"), { statusCode: 410 });
    });
    const { deliverPush } = await import("@/lib/push");
    expect(await deliverPush({ societyId: "soc-1" })).toEqual({ sent: 1, failed: 1 });
    expect(rpc).toHaveBeenCalledWith("claim_push_batch", { p_limit: 200, p_society: "soc-1" });
    expect(rpc).toHaveBeenCalledWith("finish_push_batch", { p_sent: ["a"], p_failed: ["b"] });
    expect(del).toHaveBeenCalledWith(["d2"]);
    expect(upd).toHaveBeenCalledWith(["d1"]);
    const payload = JSON.parse(sendNotification.mock.calls[0]![1] as string);
    expect(payload).toMatchObject({ title: "Update a", url: "/complaints/1" });
  });

  it("never throws, even when the claim fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deliverPush } = await import("@/lib/push");
    expect(await deliverPush()).toEqual({ sent: 0, failed: 0 });
    log.mockRestore();
  });
});

describe("sendTestPush", () => {
  it("does nothing until the VAPID keys are set", async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    const { sendTestPush } = await import("@/lib/push");
    expect(await sendTestPush("asha", "en")).toBe(0);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sends one notification in the person's language to each of their own devices and counts the ones that took it", async () => {
    const eq = vi.fn(async () => ({
      data: [
        { id: "d1", profile_id: "asha", endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: "k", auth: "a" },
        { id: "d2", profile_id: "asha", endpoint: "https://fcm.googleapis.com/fcm/send/2", p256dh: "k", auth: "a" },
      ],
    }));
    rows.mockReturnValue([]);
    selectEq.mockImplementation(eq);
    sendNotification.mockImplementation(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("/2")) throw Object.assign(new Error("gone"), { statusCode: 410 });
    });
    const { sendTestPush } = await import("@/lib/push");
    expect(await sendTestPush("asha", "te")).toBe(1);
    expect(eq).toHaveBeenCalledWith("profile_id", "asha");
    const payload = JSON.parse(sendNotification.mock.calls[0]![1] as string);
    expect(payload.title).toContain("ఆంగన్");
    expect(payload.url).toBe("/account");
    expect(del).toHaveBeenCalledWith(["d2"]);
  });
});
