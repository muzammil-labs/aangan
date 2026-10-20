import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// Documents: committee uploads, every member reads, removal is a soft delete.

let db: PGlite;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const rows = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

let n = 0;
async function add(user: string = ids.presA, society: string = ids.societyA, mime = "application/pdf", bytes = 120_000) {
  const [d] = await rows<{ id: string }>(user,
    `insert into public.documents (society_id, title, category, path, mime, bytes, uploaded_by)
     values ($1, 'Society bylaws 2026', 'bylaws', $2, $3, $4, $5) returning id`,
    [society, `${society}/doc-${++n}.pdf`, mime, bytes, user]);
  return d.id;
}

describe("uploading", () => {
  it("committee (notices.manage) adds a document and it is audited", async () => {
    const id = await add();
    expect((await db.query("select 1 from public.audit_log where entity = 'documents' and entity_id = $1", [id])).rows).toHaveLength(1);
  });

  it("residents can't add one, nor into another society", async () => {
    await expect(add(ids.resA)).rejects.toThrow(/row-level security/);
    await expect(add(ids.presA, ids.societyB)).rejects.toThrow(/row-level security/);
  });

  it("only PDFs and JPEG/PNG images, up to 10 MB", async () => {
    await expect(add(ids.presA, ids.societyA, "application/zip")).rejects.toThrow(/check constraint/);
    await expect(add(ids.presA, ids.societyA, "application/pdf", 10_485_761)).rejects.toThrow(/check constraint/);
  });
});

describe("reading and removing", () => {
  it("every member of the society reads; other societies and outsiders don't", async () => {
    const id = await add();
    expect((await rows<{ id: string }>(ids.resA, "select id from public.documents")).map((r) => r.id)).toEqual([id]);
    expect(await rows(ids.resB, "select id from public.documents")).toEqual([]);
    expect(await rows(ids.outsider, "select id from public.documents")).toEqual([]);
    expect(await rows(ids.pendingA, "select id from public.documents")).toEqual([]);
  });

  it("a soft-deleted document disappears for residents; only committee can remove one", async () => {
    const id = await add();
    expect(await rows(ids.resA, "update public.documents set deleted_at = now() where id = $1 returning id", [id])).toEqual([]);
    await rows(ids.presA, "update public.documents set deleted_at = now() where id = $1", [id]);
    expect(await rows(ids.resA, "select id from public.documents")).toEqual([]);
  });

  it("nobody can hard-delete", async () => {
    const id = await add();
    await expect(rows(ids.presA, "delete from public.documents where id = $1", [id])).rejects.toThrow(/permission denied/);
  });
});
