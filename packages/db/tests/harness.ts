import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listMigrations, readMigration } from "../src/migrations";

// In-process Postgres with the Supabase auth shim + every migration applied.
// No Docker needed, so these tests run the same on Windows, CI and anywhere else.

const here = dirname(fileURLToPath(import.meta.url));

// Applying every migration takes several seconds, and every test file starts from a fresh database. So the migrated database is
// built once, saved to a git-ignored cache keyed by a hash of the shim + migrations, and later databases start from that snapshot.
// Any change to a migration changes the hash, so a stale snapshot can never be used.
const cacheDir = join(here, "..", ".cache");

function fingerprint(): string {
  const hash = createHash("sha256");
  hash.update(readFileSync(join(here, "supabase-shim.sql")));
  for (const file of listMigrations()) hash.update(file).update(readMigration(file));
  return hash.digest("hex").slice(0, 16);
}

async function buildFresh(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync(join(here, "supabase-shim.sql"), "utf8"));
  for (const file of listMigrations()) {
    await db.exec(readMigration(file));
  }
  return db;
}

export async function createTestDb(): Promise<PGlite> {
  const snapshot = join(cacheDir, `template-${fingerprint()}.tgz`);
  if (existsSync(snapshot)) {
    try {
      return new PGlite({ loadDataDir: new Blob([readFileSync(snapshot)]) });
    } catch {
      // A damaged snapshot (e.g. a run that was killed mid-write) is simply rebuilt below.
    }
  }
  const db = await buildFresh();
  try {
    mkdirSync(cacheDir, { recursive: true });
    const tmp = `${snapshot}.${process.pid}.tmp`;
    writeFileSync(tmp, Buffer.from(await (await db.dumpDataDir("gzip")).arrayBuffer()));
    renameSync(tmp, snapshot); // atomic, so parallel test files never read a half-written snapshot
  } catch {
    // The cache is only an optimisation; tests still run without it.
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
