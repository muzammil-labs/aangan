import { beforeEach, describe, expect, it, vi } from "vitest";

// Saving a device for web push (account/push-actions.ts): only real push-service addresses and well-formed keys reach
// the database, because the server later posts to that address.

const rpc = vi.fn();
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ supabase: { rpc } }) }));

const device = (endpoint: string, over: Record<string, string> = {}) => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22), ...over } });

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ error: null });
});

describe("savePushDevice", () => {
  it("saves a device from a browser's push service", async () => {
    const { savePushDevice } = await import("../app/(app)/account/push-actions");
    expect(await savePushDevice(device("https://fcm.googleapis.com/fcm/send/abc"))).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("save_push_subscription", expect.objectContaining({ p_endpoint: "https://fcm.googleapis.com/fcm/send/abc" }));
  });

  it("refuses other hosts, plain http, look-alike hosts and bad keys without touching the database", async () => {
    const { savePushDevice } = await import("../app/(app)/account/push-actions");
    for (const bad of [
      device("https://evil.example.com/push"),
      device("http://fcm.googleapis.com/fcm/send/x"),
      device("https://fcm.googleapis.com.evil.com/x"),
      device("https://fcm.googleapis.com/fcm/send/x", { p256dh: "short" }),
      device("https://fcm.googleapis.com/fcm/send/x", { auth: "has spaces in it!" }),
      null,
      "https://fcm.googleapis.com/fcm/send/x",
    ]) {
      expect(await savePushDevice(bad)).toEqual({ ok: false });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("sendTestNotification", () => {
  it("sends a test to the caller's own devices and says how many took it", async () => {
    vi.resetModules();
    vi.doMock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: "u1" }, supabase: {} }), getProfile: async () => ({ preferred_lang: "te" }) }));
    vi.doMock("@/lib/rate-limit", () => ({ allow: async () => true, limitKey: (...p: string[]) => p.join("|") }));
    const sendTestPush = vi.fn(async () => 2);
    vi.doMock("@/lib/push", () => ({ sendTestPush }));
    const { sendTestNotification } = await import("../app/(app)/account/push-actions");
    expect(await sendTestNotification()).toEqual({ ok: true, sent: 2 });
    expect(sendTestPush).toHaveBeenCalledWith("u1", "te");
  });

  it("stops after a few tests in ten minutes", async () => {
    vi.resetModules();
    vi.doMock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: "u1" }, supabase: {} }), getProfile: async () => null }));
    vi.doMock("@/lib/rate-limit", () => ({ allow: async () => false, limitKey: (...p: string[]) => p.join("|") }));
    const sendTestPush = vi.fn();
    vi.doMock("@/lib/push", () => ({ sendTestPush }));
    const { sendTestNotification } = await import("../app/(app)/account/push-actions");
    expect(await sendTestNotification()).toEqual({ ok: false, sent: 0, tooMany: true });
    expect(sendTestPush).not.toHaveBeenCalled();
  });
});
