import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";

// Signs in as one of the demo society's people (scripts/seed-demo.mjs) with a one-time login link from
// scripts/dev-login-link.mjs, which refuses to run against a real site. No passwords are typed anywhere.

const ROOT = path.resolve(__dirname, "../../../..");
const ENV_FILE = path.join(ROOT, "apps/web/.env.local");

function demoEmail(role: "president" | "treasurer" | "resident"): string | null {
  const fromFile = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8").match(/^PLATFORM_ADMIN_EMAILS=(.*)$/m)?.[1] : undefined;
  const admin = (process.env.PLATFORM_ADMIN_EMAILS ?? fromFile ?? "").split(",")[0]?.trim().replace(/^["']|["']$/g, "").toLowerCase();
  if (!admin?.includes("@")) return null;
  const [local, domain] = admin.split("@");
  return `${local!.split("+")[0]}+${role}@${domain}`;
}

/** Skips the journey when there's no demo society to sign in to (CI without a test database). */
export function needsDemoSociety() {
  test.skip(!demoEmail("resident"), "No demo society configured (PLATFORM_ADMIN_EMAILS in apps/web/.env.local); run scripts/seed-demo.mjs.");
}

export async function signIn(page: Page, role: "president" | "treasurer" | "resident") {
  const email = demoEmail(role)!;
  const out = execFileSync("node", ["scripts/dev-login-link.mjs", email], { cwd: ROOT }).toString().trim().split("\n");
  const link = new URL(out[out.length - 1]!);
  // The link points at the dev server's address; keep the path and query, use the test's base URL.
  await page.goto(`${link.pathname}${link.search}`);
  await page.waitForURL((u) => !u.pathname.startsWith("/auth/"));
}

/** Collects console errors and page errors, so every journey also proves the page didn't break. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}
