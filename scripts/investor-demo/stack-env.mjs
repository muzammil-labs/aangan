#!/usr/bin/env node
// Turns `supabase status -o json` into KEY=VALUE lines for $GITHUB_ENV: node stack-env.mjs <status.json>
import { readFileSync } from "node:fs";

const s = JSON.parse(readFileSync(process.argv[2], "utf8"));
const pick = (...keys) => keys.map((k) => s[k]).find(Boolean);
const out = {
  NEXT_PUBLIC_SUPABASE_URL: pick("API_URL"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: pick("ANON_KEY", "PUBLISHABLE_KEY"),
  SUPABASE_SERVICE_ROLE_KEY: pick("SERVICE_ROLE_KEY", "SECRET_KEY"),
  DATABASE_URL: pick("DB_URL"),
};
for (const [k, v] of Object.entries(out)) {
  if (!v) {
    console.error(`status.json has no value for ${k}; keys: ${Object.keys(s).join(", ")}`);
    process.exit(1);
  }
  console.log(`${k}=${v}`);
}
