import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// Web push (0028): devices are saved only for oneself and only for real push services; inbox items are pushed once,
// only to people with a device, never late, and not at night unless urgent.

let db: PGlite;
async function service<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec("set role service_role");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const DAY = "2026-10-21T05:30:00Z"; // 11:00 India time
const NIGHT = "2026-10-21T17:30:00Z"; // 23:00 India time
const KEY = "B".repeat(87);
const AUTH = "a".repeat(22);
const FCM = (n: number) => `https://fcm.googleapis.com/fcm/send/device-${n}`;
const save = (who: string, endpoint: string) =>
  as(db, who, () => db.query("select public.save_push_subscription($1, $2, $3)", [endpoint, KEY, AUTH]));
const claim = (now = DAY) => service<{ id: string; title: string; preferred_lang: string }>("select * from public.claim_push_batch(200, null, $1)", [now]);
const notify = (profile: string, title: string, urgent = false, at = DAY) =>
  db.query("insert into public.inbox_items (society_id, profile_id, kind, title, link, urgent, created_at) values ($1, $2, 'ticket_update', $3, '/inbox', $4, $5)",
    [ids.societyA, profile, title, urgent, at]);
const pushState = async (title: string) =>
  (await db.query<{ push_state: string }>("select push_state from public.inbox_items where title = $1", [title])).rows.map((r) => r.push_state);

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("devices", () => {
  it("saves a device for the signed-in person, who sees only their own", async () => {
    await save(ids.resA, FCM(1));
    await save(ids.presA, FCM(2));
    const mine = await as(db, ids.resA, () => db.query<{ endpoint: string }>("select endpoint from public.push_subscriptions"));
    expect(mine.rows.map((r) => r.endpoint)).toEqual([FCM(1)]);
  });

  it("moves a device to whoever signs in on it next", async () => {
    await save(ids.resA, FCM(1));
    await save(ids.presA, FCM(1));
    const rows = await service<{ profile_id: string }>("select profile_id from public.push_subscriptions");
    expect(rows).toEqual([{ profile_id: ids.presA }]);
  });

  it("accepts only the browsers' push services, so the server never posts to other hosts", async () => {
    await expect(save(ids.resA, "https://evil.example.com/push")).rejects.toThrow(/check/);
    await expect(save(ids.resA, "http://fcm.googleapis.com/fcm/send/x")).rejects.toThrow(/check/);
    await expect(save(ids.resA, "https://fcm.googleapis.com.evil.com/x")).rejects.toThrow(/check/);
    for (const ok of ["https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-pn1p.notify.windows.com/w/?token=x"]) {
      await expect(save(ids.resA, ok)).resolves.toBeDefined();
    }
  });

  it("keeps at most 10 devices a person", async () => {
    for (let i = 0; i < 12; i++) await save(ids.resA, FCM(i));
    expect(await service("select 1 from public.push_subscriptions where profile_id = $1", [ids.resA])).toHaveLength(10);
  });

  it("can't be saved when signed out, or written to directly", async () => {
    await expect(db.query("set role anon; select public.save_push_subscription($1, $2, $3)", [FCM(1), KEY, AUTH])).rejects.toThrow();
    await db.exec("reset role");
    await expect(as(db, ids.resA, () => db.query("insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)", [ids.resA, FCM(9), KEY, AUTH]))).rejects.toThrow(/permission denied/);
  });

  it("lets a person remove their own device but not someone else's", async () => {
    await save(ids.resA, FCM(1));
    await save(ids.presA, FCM(2));
    await as(db, ids.resA, () => db.query("delete from public.push_subscriptions"));
    const left = await service<{ endpoint: string }>("select endpoint from public.push_subscriptions");
    expect(left.map((r) => r.endpoint)).toEqual([FCM(2)]);
  });
  it("forgets a person's devices when they delete their account", async () => {
    await save(ids.resA, FCM(1));
    await as(db, ids.resA, () => db.query("select public.delete_my_account()"));
    expect(await service("select 1 from public.push_subscriptions")).toHaveLength(0);
  });
});

describe("claiming pushes", () => {
  it("claims items only for people with a device, once, and records the outcome", async () => {
    await save(ids.resA, FCM(1));
    await notify(ids.resA, "For Ravi");
    await notify(ids.presA, "For Asha, no device");
    const got = await claim();
    expect(got.map((g) => g.title)).toEqual(["For Ravi"]);
    expect(await pushState("For Asha, no device")).toEqual(["skipped"]);
    expect(await claim()).toHaveLength(0);
    await service("select public.finish_push_batch($1::uuid[], '{}')", [[got[0]!.id]]);
    expect(await pushState("For Ravi")).toEqual(["sent"]);
  });

  it("never pushes news older than 12 hours", async () => {
    await save(ids.resA, FCM(1));
    await notify(ids.resA, "Old news", false, "2026-10-20T10:00:00Z");
    expect(await claim()).toHaveLength(0);
    expect(await pushState("Old news")).toEqual(["skipped"]);
  });

  it("holds back all but urgent items at night", async () => {
    await save(ids.resA, FCM(1));
    await notify(ids.resA, "Can wait", false, NIGHT);
    await notify(ids.resA, "Lift stuck with someone inside", true, NIGHT);
    expect((await claim(NIGHT)).map((g) => g.title)).toEqual(["Lift stuck with someone inside"]);
    expect(await pushState("Can wait")).toEqual(["pending"]);
  });

  it("pushes important notices only", async () => {
    await save(ids.resA, FCM(1));
    await as(db, ids.presA, () => db.query("insert into public.notices (society_id, title, body, created_by, important) values ($1, 'Water off', 'Tomorrow 10–12', $2, true), ($1, 'Diwali party', 'Clubhouse', $2, false)", [ids.societyA, ids.presA]));
    const titles = (await claim()).map((g) => g.title);
    expect(titles).toContain("Water off");
    expect(titles).not.toContain("Diwali party");
  });

  it("is for the service role only", async () => {
    await expect(as(db, ids.presA, () => db.query("select * from public.claim_push_batch()"))).rejects.toThrow(/permission denied/);
  });
});

describe("forgetting stale devices (0034)", () => {
  it("drops devices quiet for 90 days, keeps recent ones, and counts a never-used device from when it was added", async () => {
    await save(ids.resA, FCM(1));
    await save(ids.resA, FCM(2));
    await save(ids.presA, FCM(3));
    await db.query("update public.push_subscriptions set last_ok_at = now() - interval '100 days' where endpoint = $1", [FCM(1)]);
    await db.query("update public.push_subscriptions set last_ok_at = now() - interval '10 days' where endpoint = $1", [FCM(2)]);
    await db.query("update public.push_subscriptions set created_at = now() - interval '120 days' where endpoint = $1", [FCM(3)]);
    const n = await service<{ n: number }>("select app.forget_stale_push_devices() as n");
    expect(n[0]!.n).toBe(2);
    const left = await service<{ endpoint: string }>("select endpoint from public.push_subscriptions");
    expect(left.map((r) => r.endpoint)).toEqual([FCM(2)]);
  });

  it("is for the service role only", async () => {
    await expect(as(db, ids.presA, () => db.query("select app.forget_stale_push_devices()"))).rejects.toThrow(/permission denied/);
  });
});
