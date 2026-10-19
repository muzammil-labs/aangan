#!/usr/bin/env node
// DEV ONLY: prints a one-time login link for an email address, so you can test login without opening an inbox.
// Usage: npm run dev:login-link -- you@example.com
// Uses the service-role key from apps/web/.env.local; refuses to run against a production APP_URL.

import { readEnv } from "./lib/env-file.mjs";

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run dev:login-link -- you@example.com");
  process.exit(2);
}
const env = { ...readEnv(), ...process.env };
if (env.APP_URL && !/localhost|127\.0\.0\.1/.test(env.APP_URL)) {
  console.error("Refusing: APP_URL points at a real site. This script is for local testing only.");
  process.exit(1);
}
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Run npm run setup:supabase first.");
  process.exit(1);
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

// Create the user if it doesn't exist yet (already-registered is fine), then make a one-time link.
await fetch(`${url}/auth/v1/admin/users`, { method: "POST", headers, body: JSON.stringify({ email, email_confirm: true }) });
const res = await fetch(`${url}/auth/v1/admin/generate_link`, {
  method: "POST",
  headers,
  body: JSON.stringify({ type: "magiclink", email }),
});
const data = await res.json();
if (!res.ok) {
  console.error("Couldn't create a link:", JSON.stringify(data).slice(0, 300));
  process.exit(1);
}
const hash = data.hashed_token ?? data.properties?.hashed_token;
const base = (env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
console.log(`${base}/auth/confirm?token_hash=${hash}&type=magiclink`);
