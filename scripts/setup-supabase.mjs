#!/usr/bin/env node
// One-command Supabase setup. You provide ONE thing: a Supabase personal access token.
//   1. https://supabase.com/dashboard/account/tokens → "Generate new token" → copy it
//   2. Paste it into apps/web/.env.local as SUPABASE_ACCESS_TOKEN=...   (this script creates the file if missing)
//   3. npm run setup:supabase
// It then: finds your project, writes the URL and API keys into .env.local, applies every migration,
// and configures login (site URL, allowed redirects, 6-digit email codes, Google if its keys are present).
// Safe to run again at any time.

import { readFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";
import { ENV_FILE, ROOT, ensureEnvFile, readEnv, writeEnv } from "./lib/env-file.mjs";

const API = "https://api.supabase.com/v1";
ensureEnvFile();
const env = { ...readEnv(), ...process.env };
const token = env.SUPABASE_ACCESS_TOKEN;

if (!token) {
  console.log(`
One step needed:
  1. Open https://supabase.com/dashboard/account/tokens and click "Generate new token".
  2. Paste it into ${ENV_FILE} on the line SUPABASE_ACCESS_TOKEN=
  3. Run: npm run setup:supabase
`);
  writeEnv({ SUPABASE_ACCESS_TOKEN: "" });
  process.exit(1);
}

async function api(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} → ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const sql = (ref, query) => api(`/projects/${ref}/database/query`, { method: "POST", body: JSON.stringify({ query }) });

// 1. Find the project ------------------------------------------------------------
const projects = await api("/projects");
if (!projects.length) {
  console.error("No Supabase projects found. Create one at https://supabase.com/dashboard (region: Mumbai), then run this again.");
  process.exit(1);
}
const project =
  projects.find((p) => p.id === env.SUPABASE_PROJECT_REF) ??
  projects.find((p) => /aangan/i.test(p.name) && /staging/i.test(p.name)) ??
  projects.find((p) => /aangan/i.test(p.name)) ??
  (projects.length === 1 ? projects[0] : null);
if (!project) {
  console.error("Several projects found; set SUPABASE_PROJECT_REF in .env.local to one of:");
  for (const p of projects) console.error(`  ${p.id}  ${p.name}`);
  process.exit(1);
}
// Pointed at a staging env file (AANGAN_ENV_FILE), only ever touch a project whose name says staging.
if (process.env.AANGAN_ENV_FILE && !/staging/i.test(project.name)) {
  console.error(`Refusing: ${ENV_FILE} is a staging file but "${project.name}" isn't a staging project. Name it e.g. aangan-staging.`);
  process.exit(1);
}
const ref = project.id;
console.log(`✓ Project: ${project.name} (${ref}, ${project.region})${project.status === "ACTIVE_HEALTHY" ? "" : `  status: ${project.status}`}`);

// 2. API keys → .env.local --------------------------------------------------------
const keys = await api(`/projects/${ref}/api-keys?reveal=true`);
const pick = (...names) => keys.find((k) => names.includes(k.name) || names.includes(k.type))?.api_key;
const anon = pick("anon", "publishable");
const service = pick("service_role", "secret");
if (!anon || !service) throw new Error("Couldn't read the project's API keys.");

let adminEmail = env.PLATFORM_ADMIN_EMAILS;
if (!adminEmail) {
  try {
    adminEmail = execSync("git config user.email", { cwd: ROOT }).toString().trim();
  } catch {
    adminEmail = "";
  }
}
writeEnv({
  NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
  SUPABASE_SERVICE_ROLE_KEY: service,
  SUPABASE_PROJECT_REF: ref,
  PLATFORM_ADMIN_EMAILS: adminEmail,
});
console.log(`✓ Wrote URL and keys to apps/web/.env.local${adminEmail ? ` (admin: ${adminEmail})` : ""}`);

// 3. Migrations ---------------------------------------------------------------------
await sql(ref, "create schema if not exists app; create table if not exists app.schema_migrations (name text primary key, applied_at timestamptz not null default now());");
const applied = new Set((await sql(ref, "select name from app.schema_migrations")).map((r) => r.name));
const dir = join(ROOT, "packages", "db", "migrations");
const files = readdirSync(dir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
let count = 0;
for (const file of files) {
  if (applied.has(file)) continue;
  const body = readFileSync(join(dir, file), "utf8");
  await sql(ref, `begin;\n${body}\ninsert into app.schema_migrations (name) values ('${file}');\ncommit;`);
  console.log(`✓ Applied ${file}`);
  count++;
}
if (!count) console.log("✓ Database already up to date");

// 4. Auth settings -------------------------------------------------------------------
const siteUrl = (env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
const allow = new Set([
  "http://localhost:3000/**",
  "https://*.vercel.app/**",
  "https://*.netlify.app/**",
  `${siteUrl}/**`,
  ...(env.SUPABASE_EXTRA_REDIRECTS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
]);
const emailBody = (heading) => `<h2>${heading}</h2>
<p>Your Aangan login code is:</p>
<p style="font-size:28px;font-weight:600;letter-spacing:6px">{{ .Token }}</p>
<p>Or <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">tap here to log in</a>.</p>
<p style="color:#57534e;font-size:13px">The code expires in 10 minutes. If you didn't ask for it, ignore this email.</p>`;

const authConfig = {
  site_url: siteUrl,
  uri_allow_list: [...allow].join(","),
  external_email_enabled: true,
  mailer_otp_length: 6,
  mailer_otp_exp: 600,
};
if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  Object.assign(authConfig, {
    external_google_enabled: true,
    external_google_client_id: env.GOOGLE_CLIENT_ID,
    external_google_secret: env.GOOGLE_CLIENT_SECRET,
  });
}
if (env.RESEND_API_KEY && env.EMAIL_FROM) {
  const match = env.EMAIL_FROM.match(/^(.*)<(.+)>$/);
  Object.assign(authConfig, {
    smtp_host: "smtp.resend.com",
    smtp_port: "465",
    smtp_user: "resend",
    smtp_pass: env.RESEND_API_KEY,
    smtp_admin_email: (match ? match[2] : env.EMAIL_FROM).trim(),
    smtp_sender_name: (match ? match[1] : "Aangan").trim(),
  });
}
// Supabase only lets you change the email text once a custom sender (Resend) is set. Until then people get
// Supabase's stock login email: a link that /auth/confirm accepts (no 6-digit code in the email).
if (authConfig.smtp_host) {
  Object.assign(authConfig, {
    mailer_subjects_magic_link: "Your Aangan login code",
    mailer_templates_magic_link_content: emailBody("Log in to Aangan"),
    mailer_subjects_confirmation: "Your Aangan login code",
    mailer_templates_confirmation_content: emailBody("Welcome to Aangan"),
  });
}
await api(`/projects/${ref}/config/auth`, { method: "PATCH", body: JSON.stringify(authConfig) });
console.log(`✓ Login configured: site ${siteUrl}, 6-digit email codes${authConfig.external_google_enabled ? ", Google on" : ""}${authConfig.smtp_host ? ", Resend email with 6-digit codes" : ", stock login-link email (add RESEND_API_KEY + EMAIL_FROM for 6-digit codes)"}`);

console.log(`
Done. Next:
  • npm run dev, then open http://localhost:3000/login
  • Google sign-in: ${authConfig.external_google_enabled ? "enabled" : `add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local and run this again.
    Google Cloud → OAuth client (Web) → Authorized redirect URI: https://${ref}.supabase.co/auth/v1/callback`}
`);
