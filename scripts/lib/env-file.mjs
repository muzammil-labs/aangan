// Tiny helpers to read and update apps/web/.env.local without touching other lines or comments.
import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ENV_FILE = join(ROOT, "apps", "web", ".env.local");
const TEMPLATE = join(ROOT, ".env.example");

export function ensureEnvFile() {
  if (!existsSync(ENV_FILE)) copyFileSync(TEMPLATE, ENV_FILE);
  return ENV_FILE;
}

export function readEnv() {
  if (!existsSync(ENV_FILE)) return {};
  const out = {};
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

/** Sets KEY=value lines, replacing existing ones or appending new ones. */
export function writeEnv(values) {
  ensureEnvFile();
  let lines = readFileSync(ENV_FILE, "utf8").split(/\r?\n/);
  for (const [key, value] of Object.entries(values)) {
    const i = lines.findIndex((l) => l.match(new RegExp(`^\\s*${key}\\s*=`)));
    const line = `${key}=${value}`;
    if (i >= 0) lines[i] = line;
    else lines.push(line);
  }
  writeFileSync(ENV_FILE, lines.join("\n").replace(/\n*$/, "\n"));
}
