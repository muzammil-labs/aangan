import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// SQL migrations are the source of truth for the schema, RLS policies and triggers (docs/specs/database.md §6).
// Files are applied in name order: 0001_..., 0002_..., never edited after they've run anywhere.

export const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export function listMigrations(dir: string = MIGRATIONS_DIR): string[] {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .sort();
}

export function readMigration(file: string, dir: string = MIGRATIONS_DIR): string {
  return readFileSync(join(dir, file), "utf8");
}
