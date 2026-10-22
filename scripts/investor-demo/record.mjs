#!/usr/bin/env node
// Films one walkthrough of the REAL Aangan app for investors: node scripts/investor-demo/record.mjs
// The app runs on :3100 against a local Supabase (real auth, Postgres, storage) holding the sample society
// "Lakeview Residency"; people sign in with real 6-digit emailed codes (read from the local mail catcher) and Gemini reads
// the real photo and payment screenshot. Nothing on screen is faked, except the sample society's data, and the video says so.
// Env: DEMO_OUT (output folder), AI_SAMPLE_PHOTOS (folder from scripts/fetch-sample-photos.mjs), DEMO_BASE, MAIL_API.
// Every scene is wrapped: if one fails, a screenshot is kept, the failure is written to report.json and filming goes on.

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const OUT = resolve(process.env.DEMO_OUT ?? "investor-demo-out");
const PHOTOS = process.env.AI_SAMPLE_PHOTOS ?? "";
const BASE = process.env.DEMO_BASE ?? "http://localhost:3100";
const MAIL = process.env.MAIL_API ?? "http://127.0.0.1:54324";
const EMAILS = { president: "president@lakeview.test", treasurer: "treasurer@lakeview.test", resident: "ravi@lakeview.test" };
const SHOTS = join(OUT, "screenshots");
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { startedAt: new Date().toISOString(), scenes: [] };

const browser = await chromium.launch();
const tmp = join(OUT, "video-tmp");
rmSync(tmp, { recursive: true, force: true });
const ctx = await browser.newContext({
  baseURL: BASE,
  viewport: { width: 1280, height: 800 },
  locale: "en-IN",
  recordVideo: { dir: tmp, size: { width: 1280, height: 800 } },
});

// Caption bar and title cards, drawn on top of the page; the text survives page loads through sessionStorage.
await ctx.addInitScript(() => {
  const show = (text) => {
    let bar = document.getElementById("__cap");
    if (!text) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "__cap";
      bar.setAttribute("style", "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:1000px;z-index:2147483647;background:rgba(10,40,40,.92);color:#fff;font:600 21px/1.35 system-ui,sans-serif;padding:12px 22px;border-radius:14px;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none");
      (document.body || document.documentElement).appendChild(bar);
    }
    bar.textContent = text;
  };
  window.__say = (t) => { try { t ? sessionStorage.setItem("__cap", t) : sessionStorage.removeItem("__cap"); } catch {} show(t); };
  window.__card = (title, sub) => {
    let c = document.getElementById("__card");
    if (!title) { if (c) c.remove(); return; }
    if (!c) {
      c = document.createElement("div");
      c.id = "__card";
      c.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:linear-gradient(135deg,#0b3b3a,#14776f);color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:40px");
      (document.body || document.documentElement).appendChild(c);
    }
    c.innerHTML = '<div style="font:700 54px/1.15 system-ui">' + title + '</div><div style="font:500 24px/1.4 system-ui;max-width:900px;opacity:.92">' + (sub || "") + "</div>";
  };
  document.addEventListener("DOMContentLoaded", () => { try { const t = sessionStorage.getItem("__cap"); if (t) show(t); } catch {} });
});

const page = await ctx.newPage();
const say = async (t) => { try { await page.evaluate((x) => window.__say && window.__say(x), t); } catch {} };
const card = async (title, sub, ms = 3500) => {
  try { await page.evaluate(([a, b]) => window.__card(a, b), [title, sub]); } catch {}
  await sleep(ms);
  try { await page.evaluate(() => window.__card(null)); } catch {}
};
const settle = () => page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
const go = async (path, caption, ms = 2500) => {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await settle();
  if (caption) await say(caption);
  await sleep(ms);
};
const scroll = async (steps = 4, dy = 420, gap = 800) => {
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy); await sleep(gap); }
};
const scrollTop = () => page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })).then(() => sleep(900));
const shot = (name) => page.screenshot({ path: join(SHOTS, `${name}.png`) }).catch(() => {});

async function scene(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    report.scenes.push({ name, ok: true, seconds: Math.round((Date.now() - t0) / 1000) });
    console.log(`✓ ${name}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message.split("\n")[0] : String(e);
    report.scenes.push({ name, ok: false, error: msg, url: page.url() });
    console.log(`✗ ${name}: ${msg}`);
    await shot(`FAILED-${name.replace(/\W+/g, "-")}`);
  }
}

// ---- signing in with the real emailed code ----
async function mailIds(email) {
  try {
    const r = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    if (r.ok) return ((await r.json()).messages ?? []).map((m) => ({ id: m.ID, kind: "mailpit" }));
  } catch {}
  try {
    const r = await fetch(`${MAIL}/api/v1/mailbox/${encodeURIComponent(email.split("@")[0])}`);
    if (r.ok) return (await r.json()).map((m) => ({ id: m.id, kind: "inbucket", box: email.split("@")[0] }));
  } catch {}
  return [];
}
async function mailText(m) {
  const url = m.kind === "mailpit" ? `${MAIL}/api/v1/message/${m.id}` : `${MAIL}/api/v1/mailbox/${m.box}/${m.id}`;
  const j = await (await fetch(url)).json();
  return m.kind === "mailpit" ? `${j.Text ?? ""} ${j.HTML ?? ""}` : `${j.body?.text ?? ""} ${j.body?.html ?? ""}`;
}
async function newCode(email, before) {
  for (let i = 0; i < 60; i++) {
    const fresh = (await mailIds(email)).filter((m) => !before.has(m.id));
    if (fresh.length) {
      const code = (await mailText(fresh[0])).match(/(?<!\d)(\d{6})(?!\d)/);
      if (code) return code[1];
    }
    await sleep(1000);
  }
  throw new Error(`no login code arrived for ${email}`);
}
async function login(role, caption) {
  const email = EMAILS[role];
  const before = new Set((await mailIds(email)).map((m) => m.id));
  await go("/login", caption, 2200);
  await page.locator("#email").pressSequentially(email, { delay: 55 });
  await sleep(500);
  await page.locator("form:has(#email) button[type=submit]").click();
  await page.waitForURL(/\/login\/verify/, { timeout: 30_000 });
  await say("A 6-digit code is emailed. No passwords to remember or forget.");
  const code = await newCode(email, before);
  await sleep(900);
  await page.locator('input[name="code"]').pressSequentially(code, { delay: 130 });
  await sleep(500);
  await page.locator('form:has(input[name="code"]) button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  await settle();
  await sleep(1500);
}
async function logout() {
  await ctx.clearCookies();
  await page.evaluate(() => { try { sessionStorage.clear(); } catch {} }).catch(() => {});
}

function leakPhoto() {
  const sources = existsSync(join(PHOTOS, "sources.json")) ? JSON.parse(readFileSync(join(PHOTOS, "sources.json"), "utf8")) : {};
  for (const f of ["plumbing__leaking-pipe__2.jpg", "plumbing__burst-pipe__1.jpg", "plumbing__leaking-pipe__1.jpg"]) {
    if (existsSync(join(PHOTOS, f))) return { file: join(PHOTOS, f), credit: sources[f] };
  }
  throw new Error("no sample photo found in AI_SAMPLE_PHOTOS");
}

// ============================ the film ============================
await go("/", null, 500);
await card("Aangan", "Society management for gated communities and apartments. A real walkthrough of the real product, on sample data for a made-up society (Lakeview Residency, 120 flats).", 6000);

await scene("1-landing", async () => {
  await go("/", "Aangan: complaints, dues, notices, polls and money transparency in one app", 3000);
  await scroll(5, 480, 900);
  await scrollTop();
});

await scene("2-resident-login", async () => {
  await login("resident", "Residents log in with their email. Ravi lives in flat B-304.");
  await say("Signed in. Everything a resident needs is on one screen.");
  await shot("resident-home");
  await sleep(2500);
  await scroll(2, 400, 900);
});

await scene("3-photo-complaint", async () => {
  const { file, credit } = leakPhoto();
  await go("/complaints/new", "Report a problem: just add a photo", 2500);
  await say(`The photo is a real one${credit ? ` (“${credit.title.slice(0, 50)}”, ${credit.licence}, Wikimedia Commons)` : ""}. Gemini reads it.`);
  // Gemini on a free key is sometimes busy (503) or slow for a minute; a film should not hinge on one moment, so try up to three times.
  for (let attempt = 1; ; attempt++) {
    await page.locator("#photo").setInputFiles(file);
    await sleep(1200);
    await say("Gemini is reading the photo. On the free trial this can take several seconds, and reporting never depends on it.");
    const answered = await page.waitForFunction(() => { const d = document.getElementById("description"); return d && d.value.trim().length > 12; }, null, { timeout: 60_000 }).then(() => true, () => false);
    if (answered) break;
    if (attempt >= 3) throw new Error("Gemini did not answer after 3 tries");
    await say("Gemini is busy right now (free tier). Trying the photo again…");
    await go("/complaints/new", null, 9000);
  }
  await say("Done: category, title and description filled in from the photo. The resident checks and sends.");
  await shot("photo-ai-filled");
  await sleep(4500);
  await page.locator("form:has(#photo) button[type=submit]").click();
  await page.waitForURL(/\/complaints\/[0-9a-f-]{20,}/, { timeout: 45_000 });
  await say("Sent. It gets an expected fix time, and everyone can follow it.");
  await shot("complaint-sent");
  await sleep(3500);
});

// The same idea as the AI demo film (several different photos, each read by Gemini, then a results table), but in the real
// complaint form. Nothing is sent: each photo is read, the form shows what the app filled in, and we move on.
const GALLERY = [
  { expected: "plumbing", label: "Leaking pipe", files: ["plumbing__burst-pipe__1.jpg", "plumbing__leaking-pipe__1.jpg"] },
  { expected: "housekeeping", label: "Overflowing garbage bin", files: ["housekeeping__garbage__1.jpg", "housekeeping__garbage__2.jpg"] },
  { expected: "civil", label: "Cracked wall", files: ["civil__cracked-wall__1.jpg", "civil__wall-damage__1.jpg"] },
  { expected: "electrical", label: "Exposed wiring", files: ["electrical__exposed-wiring__1.jpg", "electrical__exposed-wiring__2.jpg"] },
  { expected: "none", label: "A street, no problem", files: ["none__corridor__1.jpg", "none__hallway__1.jpg"] },
];
const ACCEPT = { plumbing: ["plumbing", "water_supply", "civil"], housekeeping: ["housekeeping", "garden", "pest_control"], electrical: ["electrical"], civil: ["civil", "plumbing"] };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

await scene("3b-ai-photo-gallery", async () => {
  const rows = [];
  for (const [i, g] of GALLERY.entries()) {
    const file = g.files.map((f) => join(PHOTOS, f)).find((f) => existsSync(f));
    if (!file) continue;
    await go("/complaints/new", `Photo ${i + 1} of ${GALLERY.length}: ${g.label}. A resident adds it; Gemini reads it.`, 1800);
    let outcome = "no_answer";
    let seconds = 0;
    for (let attempt = 1; attempt <= 3 && outcome === "no_answer"; attempt++) {
      if (attempt > 1) {
        await say("Gemini is busy right now (free tier). Trying this photo again…");
        await go("/complaints/new", null, 8000);
      }
      const started = Date.now();
      await page.locator("#photo").setInputFiles(file);
      await say(`Photo ${i + 1} of ${GALLERY.length}: Gemini is reading it…`);
      outcome = await Promise.race([
        page.waitForFunction(() => { const d = document.getElementById("description"); return d && d.value.trim().length > 12; }, null, { timeout: 50_000 }).then(() => "filled"),
        page.getByText(/couldn't spot a problem in this photo/i).waitFor({ timeout: 50_000 }).then(() => "no_issue"),
      ]).catch(() => "no_answer");
      seconds = (Date.now() - started) / 1000;
    }
    let category = "", description = "";
    if (outcome === "filled") {
      await sleep(2600); // the description is typed in; let it finish
      // The category is a row of chips; the chosen one has aria-checked="true" (older builds had a dropdown).
      const chip = page.locator('[role="radio"][aria-checked="true"]').first();
      const key = (await chip.getAttribute("data-key").catch(() => null)) ?? (await page.locator("#category").inputValue().catch(() => ""));
      category = ((await chip.innerText().catch(() => "")) || key).replace(/\s*\(suggested\)\s*$/i, "").trim();
      description = await page.locator("#description").inputValue();
      const ok = (ACCEPT[g.expected] ?? [g.expected]).includes(key);
      rows.push({ photo: g.label, expected: g.expected, category, key, description, seconds, ok });
      await say(`AI says: ${category} · answered in ${seconds.toFixed(1)} s · the resident checks it before sending`);
    } else {
      const ok = g.expected === "none" && outcome === "no_issue";
      rows.push({ photo: g.label, expected: g.expected, category: outcome === "no_issue" ? "No problem seen" : "No answer", key: "", description: "", seconds, ok });
      await say(outcome === "no_issue" ? `AI says: no problem in this photo, so nothing is filled in · ${seconds.toFixed(1)} s` : "No answer in time. The resident simply types it.");
    }
    if (i === 0) await shot("gallery-first");
    await sleep(4200);
  }
  const right = rows.filter((r) => r.ok).length;
  const pad = "padding:6px 18px";
  const body = rows.map((r) => `<tr><td style="${pad}">${esc(r.photo)}</td><td style="${pad}">${esc(r.category)}</td><td style="${pad};text-align:right">${r.seconds.toFixed(1)} s</td><td style="${pad};text-align:center">${r.ok ? "✓" : "✗"}</td></tr>`).join("");
  await card(
    `${right} of ${rows.length} matched what a careful person would pick`,
    `<table style="margin:0 auto;border-collapse:collapse;font:500 22px system-ui;text-align:left"><thead><tr style="opacity:.75"><th style="padding:6px 18px">Photo</th><th style="padding:6px 18px">The AI said</th><th style="padding:6px 18px">Time</th><th></th></tr></thead><tbody>${body}</tbody></table><div style="margin-top:18px;font:500 18px system-ui;opacity:.85">Real photos (Wikimedia Commons), read live by Gemini in the real app on a free-tier key, so times are the free-trial times. A small sample, not an accuracy claim. Nothing was sent.</div>`,
    9000,
  );
  writeFileSync(join(OUT, "gallery.json"), JSON.stringify(rows, null, 2));
});

await scene("4-pay-dues", async () => {
  await go("/dues", "Dues: every flat sees what it owes, with receipts", 2800);
  const pay = page.locator('a[href^="/dues/pay/"]').first();
  await pay.waitFor({ timeout: 10_000 });
  await pay.click();
  await settle();
  await say("Paying by UPI: money goes straight to the society's own account. Aangan never holds it.");
  await sleep(2800);
  const amount = Number(await page.getByLabel("Amount paid (₹)").inputValue()) || 4125;
  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const lines = ["Payment successful", "Paid to Lakeview Residency", `Rs. ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, "UPI Ref No: 432198765432", today];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${80 + lines.length * 40}"><rect width="100%" height="100%" fill="#fff"/>${lines.map((l, i) => `<text x="24" y="${52 + i * 40}" font-family="sans-serif" font-size="26" fill="#111">${l}</text>`).join("")}</svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const button = page.getByText("Read it from my screenshot");
  if (await button.isVisible()) {
    await say("The resident adds the payment screenshot (drawn for this demo). Gemini reads the reference number.");
    await page.locator('input[type="file"]').setInputFiles({ name: "payment.png", mimeType: "image/png", buffer: png });
    await page.getByText(/Filled in from your screenshot/).waitFor({ timeout: 90_000 });
    await say("Reference number and amount filled in from the screenshot. The treasurer still checks the bank.");
    await shot("payment-ai-filled");
    await sleep(4000);
  } else {
    await page.getByLabel("UTR / UPI reference number").fill("432198765432");
  }
  await page.getByRole("button", { name: /I've paid/ }).click();
  await settle();
  await say("Submitted. It now waits for the treasurer to confirm it.");
  await sleep(3000);
});

await scene("5-notices-polls-more", async () => {
  await go("/notices", "Notices from the committee, read by residents", 3000);
  await go("/polls", "Polls: one vote per flat, results everyone can see", 3500);
  await go("/amenities", "Book the clubhouse and other amenities", 2800);
  await go("/emergency", "Emergency: call 112 first, then the society's own numbers", 3000);
  await go("/transparency", "Money transparency: where every rupee went, for every resident", 3000);
  await scroll(3, 420, 900);
});

await scene("6-telugu", async () => {
  await go("/home", "Residents can switch the app to Telugu", 1800);
  await page.getByRole("button", { name: /Account menu/ }).click();
  await sleep(900);
  await page.getByRole("menuitemradio", { name: "తెలుగు" }).click();
  await settle();
  await say("Telugu throughout. (Wording is a draft awaiting a native-speaker review.)");
  await shot("telugu-home");
  await sleep(3500);
  await go("/complaints", null, 2500);
  await page.getByRole("button", { name: /Account menu|ఖాతా మెనూ/ }).click();
  await sleep(700);
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await settle();
  await sleep(1200);
});

await logout();
await scene("7-committee", async () => {
  await login("president", "Now the committee side. The president logs in the same way.");
  await go("/committee", "Committee today: what needs a decision, what's overdue, what's collected", 3500);
  await shot("committee-today");
  await scroll(4, 420, 900);
  await go("/complaints", "Every complaint, with overdue work at the top", 3000);
  const first = page.locator('a[href^="/complaints/"]').filter({ hasNotText: /Report|Export/ }).first();
  await first.click().catch(() => {});
  await settle();
  await say("Open a complaint to assign it, update its status and see the AI's suggestions (if the committee turns them on).");
  await shot("complaint-detail");
  await sleep(4000);
  await scroll(3, 420, 900);
});

await scene("8-committee-money", async () => {
  await go("/committee/expenses", "Spending needs a second committee member to approve, enforced in the database", 3500);
  await go("/committee/members", "Members and flats", 2500);
  await go("/committee/flats", "All 120 flats", 2500);
  await go("/committee/vendors", "Vendors and contracts", 2500);
  await go("/committee/activity", "A permanent log of who did what", 3000);
  await go("/reports", "Monthly report: figures checked against the ledger", 2500);
  await page.getByRole("link", { name: /so far/ }).first().click().catch(() => {});
  await settle();
  await shot("monthly-report");
  await sleep(2500);
  await scroll(4, 480, 900);
});

await logout();
await scene("9-treasurer", async () => {
  await login("treasurer", "The treasurer logs in. The payment Ravi submitted is waiting.");
  await go("/committee/payments", "The payments queue: check each against the bank, then confirm", 3500);
  await shot("payments-queue");
  const confirm = page.getByRole("button", { name: /Confirm received/ }).first();
  if (await confirm.isVisible().catch(() => false)) {
    await confirm.click();
    await settle();
    await say("Confirmed. The resident gets a receipt, and the books update.");
    await sleep(3500);
  }
  await go("/committee/dues", "Dues: collected vs pending, and who is overdue", 3500);
  await scroll(3, 420, 900);
});

await scene("10-ledger-report", async () => {
  await go("/reports", "The month's report updates from the same books", 2500);
  await page.getByRole("link", { name: /so far/ }).first().click().catch(() => {});
  await settle();
  await sleep(3000);
});

await card(
  "Real login. Real database. Real AI.",
  "Complaints with photo reading · UPI dues with screenshot reading · notices and polls · money transparency · monthly reports · Telugu. Money is never held by Aangan, and every spend needs a second person.",
  7000,
);

report.finishedAt = new Date().toISOString();
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
const video = page.video();
await page.close();
await ctx.close();
renameSync(await video.path(), join(OUT, "aangan-investor-demo.webm"));
rmSync(tmp, { recursive: true, force: true });
await browser.close();
const failed = report.scenes.filter((s) => !s.ok);
console.log(`Film written. ${report.scenes.length - failed.length}/${report.scenes.length} scenes ok${failed.length ? `; failed: ${failed.map((s) => s.name).join(", ")}` : ""}`);
