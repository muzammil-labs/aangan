#!/usr/bin/env node
// DEV ONLY: Kimi K3 through TokenRouter (OpenAI-compatible) for offline, NON-PERSONAL work: interface translation
// drafts, synthetic demo text, help-article drafts, eval grading. Never residents' data, and nothing the running
// product depends on (docs/board-review.md §11). The free model is a promotion that can end without notice.
//
//   node scripts/kimi.mjs ping                 latency + JSON check
//   node scripts/kimi.mjs translate te         Telugu drafts for interface strings missing from messages/te.ts
//
// Needs TOKENROUTER_API_KEY in apps/web/.env.local (put it there yourself; never paste keys in chat).
// Optional: TOKENROUTER_BASE_URL (default https://api.tokenrouter.com/v1), TOKENROUTER_MODEL (default moonshotai/kimi-k3-free).

import { readEnv } from "./lib/env-file.mjs";

const env = { ...readEnv(), ...process.env };
const key = env.TOKENROUTER_API_KEY;
const base = (env.TOKENROUTER_BASE_URL || "https://api.tokenrouter.com/v1").replace(/\/$/, "");
const model = env.TOKENROUTER_MODEL || "moonshotai/kimi-k3-free";
if (!key) {
  console.error("Add TOKENROUTER_API_KEY to apps/web/.env.local first.");
  process.exit(1);
}

// A safety net, not a licence: refuse anything that looks like personal data.
const PERSONAL = [/[\w.+-]+@[\w-]+\.[\w.]+/, /\b\d{10,}\b/, /\b[\w.-]{2,}@[a-z]{2,}\b/i];
function assertNonPersonal(text) {
  const hit = PERSONAL.find((re) => re.test(text));
  if (hit) throw new Error(`Refusing to send: the text looks like it contains personal data (${hit}).`);
}

async function chat(prompt, { json = false, maxTokens = 2000 } = {}) {
  assertNonPersonal(prompt);
  const started = Date.now();
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: maxTokens,
      ...(json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  return { text: body.choices?.[0]?.message?.content ?? "", ms: Date.now() - started, usage: body.usage };
}

const leaves = (tree, prefix = "") =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [[`${prefix}${k}`, v]] : leaves(v, `${prefix}${k}.`)));

const [cmd, arg] = process.argv.slice(2);

if (cmd === "ping") {
  const r = await chat('Reply with JSON only: {"ok": true, "telugu": "<the Telugu word for complaint>"}', { json: true, maxTokens: 200 });
  let parsed = null;
  try {
    parsed = JSON.parse(r.text);
  } catch {}
  console.log(`model ${model} · ${r.ms} ms · JSON ${parsed ? "valid" : "INVALID"} ·`, r.text.slice(0, 200));
} else if (cmd === "translate") {
  const names = { te: "Telugu", hi: "Hindi", ur: "Urdu" };
  if (!names[arg]) throw new Error("Usage: node scripts/kimi.mjs translate te|hi|ur");
  const { en } = await import("../apps/web/messages/en.ts");
  const have = new Set(arg === "te" ? leaves((await import("../apps/web/messages/te.ts")).te).map(([k]) => k) : []);
  const missing = Object.fromEntries(leaves(en).filter(([k]) => !have.has(k) && !k.startsWith("language.names.")));
  if (!Object.keys(missing).length) {
    console.log(`Nothing missing for ${arg}.`);
    process.exit(0);
  }
  const prompt = `Translate these interface strings of Aangan, an apartment-society app in Hyderabad, into simple, natural ${names[arg]} as people in Hyderabad speak and read it.
Keep {placeholders} exactly. Keep brand names (Aangan, UPI, WhatsApp, UTR) as they are. Use common loanwords people actually use rather than formal coinages.
Tone: calm, plain, neighbourly. Return JSON only, same keys, translated values.

${JSON.stringify(missing, null, 2)}`;
  const r = await chat(prompt, { json: true, maxTokens: 8000 });
  const out = JSON.parse(r.text);
  const bad = Object.entries(out).filter(([k, v]) => {
    const want = (missing[k]?.match(/\{\w+\}/g) ?? []).sort().join();
    return typeof v !== "string" || (String(v).match(/\{\w+\}/g) ?? []).sort().join() !== want;
  });
  console.error(`${Object.keys(out).length} drafts in ${r.ms} ms; ${bad.length} with placeholder problems${bad.length ? `: ${bad.map(([k]) => k).join(", ")}` : ""}.`);
  console.error(`Drafts only: a native reviewer checks them before they go into messages/${arg}.ts.`);
  console.log(JSON.stringify(out, null, 2));
} else {
  console.error("Usage: node scripts/kimi.mjs ping | translate te|hi|ur");
  process.exit(2);
}
