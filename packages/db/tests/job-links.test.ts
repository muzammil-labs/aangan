import { createHash, randomBytes } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Staff job links (0019): the committee shares a complaint as a link; staff act on it without logging in.

let db: PGlite;
let staffA: string;
let staffA2: string;
let ticket: string;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

const rows = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

/** The /j route calls these with the service role. */
async function service<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec("set role service_role");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const view = async (token: string) =>
  (await service<{ v: Record<string, unknown> }>("select public.job_view($1) as v", [hash(token)]))[0].v;
const act = async (token: string, action: string, extra: { eta?: number; path?: string; reason?: string } = {}) =>
  (await service<{ v: Record<string, unknown> }>("select public.job_act($1, $2, $3, $4, $5) as v",
    [hash(token), action, extra.eta ?? null, extra.path ?? null, extra.reason ?? null]))[0].v;
const status = async () =>
  (await db.query<{ status: string; eta_at: string | null; first_resolved_at: string | null; no_photo_reason: string | null }>(
    "select status, eta_at, first_resolved_at, no_photo_reason from public.tickets where id = $1", [ticket])).rows[0];

async function issue(user: string = ids.presA) {
  const token = newToken();
  await rows(user, "select public.issue_job_link($1, $2)", [ticket, hash(token)]);
  return token;
}

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  [staffA, staffA2] = (await db.query<{ id: string }>(
    "insert into public.staff (society_id, name, staff_type) values ($1, 'Ramesh', 'plumber'), ($1, 'Suresh', 'plumber') returning id",
    [ids.societyA])).rows.map((r) => r.id);
  [{ id: ticket }] = await rows<{ id: string }>(ids.resA,
    `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
     values ($1, $2, $3, 'unit', 'plumbing', 'Tap leaking in kitchen') returning id`, [ids.societyA, ids.unitA101, ids.resA]);
  await rows(ids.presA, "select public.update_ticket($1, 'assigned', $2)", [ticket, staffA]);
});

describe("issuing links", () => {
  it("only complaint managers in the society issue them, and only for an assigned, open complaint", async () => {
    await expect(issue(ids.resA)).rejects.toThrow(/not_allowed/);
    await expect(issue(ids.presB)).rejects.toThrow(/not_allowed/);
    const token = await issue();
    expect(await view(token)).toMatchObject({ state: "ok", title: "Tap leaking in kitchen", staff_name: "Ramesh", flat: "A-101" });
  });

  it("a new link replaces the old one; the committee can see links but never the hash", async () => {
    const first = await issue();
    const second = await issue();
    expect((await view(first)).state).toBe("moved");
    expect((await view(second)).state).toBe("ok");
    expect(await as(db, ids.presA, () => count(db, "select id from public.job_links"))).toBe(2);
    await expect(rows(ids.presA, "select token_hash from public.job_links")).rejects.toThrow(/permission denied/);
    expect(await as(db, ids.resA, () => count(db, "select id from public.job_links"))).toBe(0);
  });

  it("signed-in people can't call the link functions, even with the right hash", async () => {
    const token = await issue();
    await expect(rows(ids.presA, "select public.job_view($1)", [hash(token)])).rejects.toThrow(/permission denied/);
    await expect(rows(ids.resA, "select public.job_act($1, 'done')", [hash(token)])).rejects.toThrow(/permission denied/);
    await expect(rows(null, "select public.job_act($1, 'done')", [hash(token)])).rejects.toThrow(/permission denied/);
  });

  it("an unknown or expired token shows nothing about the job", async () => {
    expect(await view(newToken())).toEqual({ state: "invalid" });
    const token = await issue();
    await db.query("update public.job_links set expires_at = now() - interval '1 minute'");
    expect(await view(token)).toEqual({ state: "invalid" });
    await expect(act(token, "on_my_way", { eta: 30 })).rejects.toThrow(/link_invalid/);
  });

  it("the job view never carries the resident's name, email or phone", async () => {
    const token = await issue();
    const v = JSON.stringify(await view(token));
    expect(v).not.toContain("Ravi");
    expect(v).not.toContain(ids.resA);
  });
});

describe("acting on a link", () => {
  it("On my way sets the arrival time and tells the resident", async () => {
    const token = await issue();
    await act(token, "on_my_way", { eta: 30 });
    const t = await status();
    expect(t.status).toBe("in_progress");
    expect(new Date(t.eta_at!).getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and title like '%Ramesh is on the way%'", [ids.resA])).toBe(1);
    expect(await count(db, "select 1 from public.ticket_events where ticket_id = $1 and actor_staff_id = $2", [ticket, staffA])).toBe(1);
    await expect(act(token, "on_my_way", { eta: 2 })).rejects.toThrow(/bad_eta/);
  });

  it("Done needs an after photo or a reason; a photo path must belong to this complaint", async () => {
    const token = await issue();
    await expect(act(token, "done")).rejects.toThrow(/photo_required/);
    await expect(act(token, "photo", { path: `${ids.societyB}/${ticket}/x.jpg` })).rejects.toThrow(/bad_path/);
    await act(token, "photo", { path: `${ids.societyA}/${ticket}/after.jpg` });
    expect((await view(token)).after).toEqual([`${ids.societyA}/${ticket}/after.jpg`]);
    await act(token, "done");
    const t = await status();
    expect(t).toMatchObject({ status: "resolved", no_photo_reason: null, eta_at: null });
    expect(t.first_resolved_at).not.toBeNull();
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and title like '%marked fixed. Please confirm'", [ids.resA])).toBe(1);
    // Pressing Done again (a retry on a bad connection) changes nothing.
    await act(token, "done");
    expect(await count(db, "select 1 from public.ticket_events where ticket_id = $1 and data->>'status' = 'resolved'", [ticket])).toBe(1);
  });

  it("Done without a photo is allowed with a reason, and recorded", async () => {
    const token = await issue();
    await act(token, "done", { reason: "not_visible" });
    expect((await status()).no_photo_reason).toBe("not_visible");
  });

  it("after a reopen the same link works, but needs a new after photo, and the first fix time is kept", async () => {
    const token = await issue();
    await act(token, "done", { reason: "no_camera" });
    const firstFix = (await status()).first_resolved_at;
    await rows(ids.resA, "select public.close_ticket($1, true, null, 'Still leaking')", [ticket]);
    expect((await view(token)).state).toBe("ok");
    await act(token, "photo", { path: `${ids.societyA}/${ticket}/old.jpg` });
    await db.query("update public.ticket_media set created_at = now() - interval '1 day' where path like '%old.jpg'");
    await expect(act(token, "done")).rejects.toThrow(/photo_required/);
    await act(token, "photo", { path: `${ids.societyA}/${ticket}/new.jpg` });
    await act(token, "done");
    expect((await status()).first_resolved_at).toEqual(firstFix);
  });

  it("caps uploads per link", async () => {
    const token = await issue();
    for (let i = 0; i < 6; i++) await act(token, "photo", { path: `${ids.societyA}/${ticket}/${i}.jpg` });
    await expect(act(token, "photo", { path: `${ids.societyA}/${ticket}/7.jpg` })).rejects.toThrow(/too_many/);
  });
});

describe("links stop working", () => {
  it("when the job is reassigned", async () => {
    const token = await issue();
    await rows(ids.presA, "select public.update_ticket($1, 'assigned', $2)", [ticket, staffA2]);
    expect((await view(token)).state).toBe("moved");
    await expect(act(token, "done", { reason: "no_camera" })).rejects.toThrow(/link_invalid/);
  });

  it("when the resident confirms the fix", async () => {
    const token = await issue();
    await act(token, "done", { reason: "no_camera" });
    await rows(ids.resA, "select public.close_ticket($1, false, 5::smallint)", [ticket]);
    expect(await view(token)).toMatchObject({ state: "closed" });
    await expect(act(token, "photo", { path: `${ids.societyA}/${ticket}/late.jpg` })).rejects.toThrow(/link_invalid/);
  });

  it("when the staff member is deactivated, or the committee revokes it", async () => {
    let token = await issue();
    await rows(ids.presA, "update public.staff set active = false where id = $1", [staffA]);
    expect((await view(token)).state).toBe("moved");
    await rows(ids.presA, "update public.staff set active = true where id = $1", [staffA]);
    token = await issue();
    await expect(rows(ids.resA, "select public.revoke_job_link($1)", [ticket])).rejects.toThrow(/not_allowed/);
    await rows(ids.presA, "select public.revoke_job_link($1)", [ticket]);
    expect((await view(token)).state).toBe("moved");
    expect(await count(db, "select 1 from public.ticket_events where ticket_id = $1 and kind = 'link_revoked'", [ticket])).toBe(2);
  });
});

describe("first fix time", () => {
  it("is set when the committee marks a complaint fixed too", async () => {
    await rows(ids.presA, "select public.update_ticket($1, 'resolved')", [ticket]);
    expect((await status()).first_resolved_at).not.toBeNull();
  });
});
