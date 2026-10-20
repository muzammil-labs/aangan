import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Polls: one vote per flat, secret ballot, results hidden until you've voted.

let db: PGlite;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const rows = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();

async function post(user: string = ids.presA, society: string = ids.societyA, closesAt = tomorrow()) {
  const [p] = await rows<{ id: string }>(user,
    `insert into public.polls (society_id, question, options, closes_at, created_by)
     values ($1, 'Repaint the clubhouse this year?', array['Yes', 'No', 'Next year'], $2, $3) returning id`,
    [society, closesAt, user]);
  return p.id;
}
const vote = (user: string, poll: string, unit: string, option: number) =>
  rows(user, "select public.cast_vote($1, $2, $3)", [poll, unit, option]);
const results = async (user: string, poll: string) =>
  (await rows<{ poll_results: { closed: boolean; voted: boolean; flats_total: number; flats_voted: number; counts: number[] | null } }>(
    user, "select public.poll_results($1)", [poll]))[0].poll_results;

describe("posting polls", () => {
  it("committee posts a poll and every other member gets an inbox item", async () => {
    const poll = await post();
    expect(await count(db, "select 1 from public.inbox_items where kind = 'poll' and link = $1 and profile_id = $2", [`/polls#${poll}`, ids.resA])).toBe(1);
    expect(await count(db, "select 1 from public.inbox_items where kind = 'poll' and profile_id = $1", [ids.presA])).toBe(0);
  });

  it("residents can't post one, and nobody can post into another society or with a past close time", async () => {
    await expect(post(ids.resA)).rejects.toThrow(/row-level security/);
    await expect(post(ids.presB, ids.societyA)).rejects.toThrow(/row-level security/);
    await expect(post(ids.presA, ids.societyA, new Date(Date.now() - 1000).toISOString())).rejects.toThrow(/row-level security/);
  });

  it("needs between two and eight options", async () => {
    await expect(
      rows(ids.presA, "insert into public.polls (society_id, question, options, closes_at, created_by) values ($1, 'Only one choice here', array['Yes'], $2, $3)",
        [ids.societyA, tomorrow(), ids.presA]),
    ).rejects.toThrow(/check constraint/);
  });

  it("members see their society's polls and no one else's", async () => {
    const poll = await post();
    expect((await rows(ids.resA, "select id from public.polls")).map((r) => (r as { id: string }).id)).toEqual([poll]);
    expect(await rows(ids.resB, "select id from public.polls")).toEqual([]);
    expect(await rows(ids.outsider, "select id from public.polls")).toEqual([]);
  });
});

describe("voting", () => {
  it("a resident votes for their flat; a second vote from the same flat is refused", async () => {
    const poll = await post();
    await vote(ids.resA, poll, ids.unitA101, 1);
    await expect(vote(ids.resA, poll, ids.unitA101, 0)).rejects.toThrow(/already_voted/);
  });

  it("can't vote for a flat that isn't yours, as a pending member, or in another society", async () => {
    const poll = await post();
    await expect(vote(ids.resA, poll, ids.unitA102, 0)).rejects.toThrow(/not_allowed/);
    await expect(vote(ids.pendingA, poll, ids.unitA101, 0)).rejects.toThrow(/not_allowed/);
    await expect(vote(ids.resB, poll, ids.unitB101, 0)).rejects.toThrow(/not_allowed/);
  });

  it("rejects an option that doesn't exist and votes after the poll has closed", async () => {
    const poll = await post();
    await expect(vote(ids.resA, poll, ids.unitA101, 3)).rejects.toThrow(/bad_option/);
    await expect(vote(ids.resA, poll, ids.unitA101, -1)).rejects.toThrow(/bad_option/);
    await rows(ids.presA, "select public.close_poll($1)", [poll]);
    await expect(vote(ids.resA, poll, ids.unitA101, 0)).rejects.toThrow(/poll_closed/);
  });

  it("residents can't write votes directly", async () => {
    const poll = await post();
    await expect(
      rows(ids.resA, "insert into public.poll_votes (poll_id, unit_id, society_id, option_index) values ($1, $2, $3, 0)",
        [poll, ids.unitA101, ids.societyA]),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("secret ballot and results", () => {
  it("nobody can read what another flat chose, and nobody can read their own choice either", async () => {
    const poll = await post();
    await vote(ids.resA, poll, ids.unitA101, 2);
    // Only "which of my flats have voted" is readable; the chosen option isn't, for anyone.
    expect(await rows(ids.resA, "select poll_id, unit_id from public.poll_votes")).toHaveLength(1);
    expect(await rows(ids.presA, "select poll_id, unit_id from public.poll_votes")).toEqual([]);
    expect(await rows(ids.resB, "select poll_id from public.poll_votes")).toEqual([]);
    await expect(rows(ids.resA, "select option_index from public.poll_votes")).rejects.toThrow(/permission denied/);
    await expect(rows(ids.presA, "select * from public.poll_votes")).rejects.toThrow(/permission denied/);
  });

  it("the schema doesn't record who cast a vote", async () => {
    const cols = await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'poll_votes'");
    expect(cols.rows.map((r) => r.column_name)).not.toContain("voted_by");
  });

  it("counts stay hidden from every member, committee included, until their own flat has voted", async () => {
    const poll = await post();
    await vote(ids.presA, poll, ids.unitA102, 0);
    expect(await results(ids.treasA, poll)).toMatchObject({ closed: false, voted: false, flats_total: 2, flats_voted: 1, counts: null });
    expect(await results(ids.resA, poll)).toMatchObject({ voted: false, counts: null });
    await vote(ids.resA, poll, ids.unitA101, 1);
    expect((await results(ids.resA, poll)).counts).toEqual([1, 1, 0]);
    expect((await results(ids.presA, poll)).counts).toEqual([1, 1, 0]);
  });

  it("closing a poll shows everyone the counts; only committee can close, and outsiders get nothing", async () => {
    const poll = await post();
    await vote(ids.presA, poll, ids.unitA102, 0);
    await expect(rows(ids.resA, "select public.close_poll($1)", [poll])).rejects.toThrow(/not_allowed/);
    await rows(ids.presA, "select public.close_poll($1)", [poll]);
    expect(await results(ids.resA, poll)).toMatchObject({ closed: true, counts: [1, 0, 0] });
    expect(await results(ids.treasA, poll)).toMatchObject({ closed: true, counts: [1, 0, 0] });
    await expect(results(ids.resB, poll)).rejects.toThrow(/not_allowed/);
    await expect(results(ids.outsider, poll)).rejects.toThrow(/not_allowed/);
  });

  it("blank or oversized choices are refused by the database", async () => {
    const insert = (options: string) =>
      rows(ids.presA, `insert into public.polls (society_id, question, options, closes_at, created_by) values ($1, 'A fair question', ${options}, $2, $3)`, [ids.societyA, tomorrow(), ids.presA]);
    await expect(insert("array['Yes', '  ']")).rejects.toThrow(/check constraint/);
    await expect(insert("array['Yes', repeat('x', 101)]")).rejects.toThrow(/check constraint/);
  });
});

describe("quorum", () => {
  it("reports whether enough flats have voted", async () => {
    const [p] = await rows<{ id: string }>(ids.presA,
      `insert into public.polls (society_id, question, options, closes_at, created_by, quorum_percent)
       values ($1, 'Approve the 2026-27 budget?', array['Yes', 'No'], $2, $3, 60) returning id`, [ids.societyA, tomorrow(), ids.presA]);
    await vote(ids.presA, p.id, ids.unitA102, 0);
    expect(await results(ids.presA, p.id)).toMatchObject({ quorum_percent: 60, quorum_met: false }); // 1 of 2 flats = 50%
    await vote(ids.resA, p.id, ids.unitA101, 1);
    expect(await results(ids.presA, p.id)).toMatchObject({ quorum_met: true });
  });

  it("is absent for polls without a quorum, and must be between 1 and 100", async () => {
    const poll = await post();
    expect(await results(ids.presA, poll)).toMatchObject({ quorum_percent: null, quorum_met: null });
    await expect(rows(ids.presA, "insert into public.polls (society_id, question, options, closes_at, created_by, quorum_percent) values ($1, 'A fair question', array['Yes','No'], $2, $3, 150)",
      [ids.societyA, tomorrow(), ids.presA])).rejects.toThrow(/check constraint/);
  });
});

