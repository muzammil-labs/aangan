import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listMigrations, readMigration } from "../src/migrations";

// In-process Postgres with the Supabase auth shim + every migration applied.
// No Docker needed, so these tests run the same on Windows, CI and anywhere else.

const here = dirname(fileURLToPath(import.meta.url));

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync(join(here, "supabase-shim.sql"), "utf8"));
  for (const file of listMigrations()) {
    await db.exec(readMigration(file));
  }
  return db;
}

/** Runs `fn` as a signed-in user (role `authenticated`, auth.uid() = userId) or as `anon` when userId is null. */
export async function as<T>(db: PGlite, userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${userId ? "authenticated" : "anon"}`);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ""]);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

/** Number of rows a query returns. */
export async function count(db: PGlite, sql: string, params: unknown[] = []): Promise<number> {
  return (await db.query(sql, params)).rows.length;
}
