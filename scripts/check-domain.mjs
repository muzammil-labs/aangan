#!/usr/bin/env node
// Checks that a custom domain is wired up for Aangan: website, Resend email (SPF, DKIM, MX) and DMARC.
// Usage: npm run domain:check -- aangan.in
// Steps for adding a domain: docs/runbooks/domain-setup.md

import { promises as dns } from "node:dns";

const domain = (process.argv[2] || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
if (!domain) {
  console.error("Usage: npm run domain:check -- yourdomain.in");
  process.exit(2);
}

async function txt(name) {
  try {
    return (await dns.resolveTxt(name)).map((parts) => parts.join(""));
  } catch {
    return [];
  }
}

async function resolvesWeb(name) {
  const results = await Promise.allSettled([dns.resolve4(name), dns.resolveCname(name)]);
  return results.some((r) => r.status === "fulfilled" && r.value.length > 0);
}

async function mx(name) {
  try {
    return await dns.resolveMx(name);
  } catch {
    return [];
  }
}

async function httpsOk(name) {
  try {
    const res = await fetch(`https://${name}`, { redirect: "follow", signal: AbortSignal.timeout(10_000) });
    return res.ok;
  } catch {
    return false;
  }
}

const checks = [
  {
    label: `Website: ${domain} points to the host`,
    run: () => resolvesWeb(domain),
    fix: "Add the A/CNAME record your host shows (runbook step 2).",
  },
  {
    label: `Website: https://${domain} loads`,
    run: () => httpsOk(domain),
    fix: "Wait for DNS + HTTPS (up to an hour), and check the domain is added in the host's dashboard.",
  },
  {
    label: `Email: MX on send.${domain} (Resend bounces)`,
    run: async () => (await mx(`send.${domain}`)).length > 0,
    fix: "Copy the MX record for 'send' from Resend → Domains (runbook step 3).",
  },
  {
    label: `Email: SPF on send.${domain}`,
    run: async () => (await txt(`send.${domain}`)).some((t) => t.startsWith("v=spf1")),
    fix: "Copy the TXT (SPF) record for 'send' from Resend → Domains.",
  },
  {
    label: `Email: DKIM on resend._domainkey.${domain}`,
    run: async () => (await txt(`resend._domainkey.${domain}`)).some((t) => t.includes("p=")),
    fix: "Copy the TXT (DKIM) record 'resend._domainkey' from Resend → Domains.",
  },
  {
    label: `Email: DMARC on _dmarc.${domain}`,
    run: async () => (await txt(`_dmarc.${domain}`)).some((t) => t.startsWith("v=DMARC1")),
    fix: 'Add TXT _dmarc = "v=DMARC1; p=none; rua=mailto:you@yourmail" (runbook step 3).',
  },
];

let failed = 0;
console.log(`\nChecking ${domain}\n`);
for (const check of checks) {
  const ok = await check.run();
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${check.label}${ok ? "" : `\n    → ${check.fix}`}`);
}
console.log(failed ? `\n${failed} check(s) need attention.\n` : "\nAll good. Finish the runbook's last step (env vars + Supabase/Google settings).\n");
process.exit(failed ? 1 : 0);
