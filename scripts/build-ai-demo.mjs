#!/usr/bin/env node
// Builds the AI demo page from what the demo workflow captured: `node scripts/build-ai-demo.mjs <folder>`.
// The folder holds capture.json (packages/ai/tests/demo.test.ts: the real Gemini answers and how long each took),
// photos/, and optionally report-en.png, report-te.png and their .json (apps/web/tests/report-picture.test.tsx).
// It writes <folder>/index.html. Three ways to open it:
//   index.html                    every scene stacked, in its final state (an overview to screenshot)
//   index.html?autoplay=1         the walkthrough, one scene at a time, typing and all (scripts/record-ai-demo.mjs films it)
//   index.html?scene=2&static=1   one scene in its final state
// Nothing on the page is invented: the category, title, description and times are the AI's own answers. What the page
// adds is the look of the app's "Report a problem" form around them, and it says so.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir || !existsSync(join(dir, "capture.json"))) {
  console.error("Usage: node scripts/build-ai-demo.mjs <folder with capture.json>");
  process.exit(1);
}
const data = JSON.parse(readFileSync(join(dir, "capture.json"), "utf8"));
if (existsSync(join(dir, "report-en.png"))) {
  const meta = (l) => (existsSync(join(dir, `report-${l}.json`)) ? JSON.parse(readFileSync(join(dir, `report-${l}.json`), "utf8")) : {});
  data.report = { en: "report-en.png", te: existsSync(join(dir, "report-te.png")) ? "report-te.png" : null, society: meta("en").society, month: meta("en").month };
}

const page = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aangan AI demo</title>
<style>
  :root { --teal:#0f766e; --teal9:#134e4a; --teal1:#ccfbf1; --teal0:#f0fdfa; --gold:#f59e0b; --ink:#1c1917; --muted:#57534e; --line:#e7e5e4; --bg:#fafaf7; --card:#fff; --ok:#047857; --bad:#b45309; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.5 system-ui, "Noto Sans", "Segoe UI", Arial, sans-serif; }
  .top { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:14px 28px; background:var(--teal9); color:#fff; }
  .brand { font-weight:700; font-size:20px; letter-spacing:.2px; display:flex; align-items:center; gap:10px; }
  .logo { display:inline-grid; place-items:center; width:30px; height:30px; border-radius:8px; background:var(--teal); font-size:16px; }
  .tag { font-size:14px; opacity:.9; }
  main { max-width:1180px; margin:0 auto; padding:26px 28px 40px; }
  .scene { padding:8px 0 30px; }
  .scene + .scene { border-top:1px solid var(--line); padding-top:30px; }
  h1 { font:700 28px/1.2 Georgia, "Noto Serif", serif; margin:0 0 4px; }
  .sub { margin:0 0 18px; color:var(--muted); }
  .grid { display:grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap:22px; align-items:start; }
  @media (max-width: 860px) { .grid { grid-template-columns: 1fr; } main { padding:18px 16px 30px; } .top { padding:12px 16px; } }
  figure { margin:0; }
  figure img { display:block; width:100%; aspect-ratio:4/3; object-fit:cover; border-radius:16px; border:1px solid var(--line); background:#e7e5e4; }
  figcaption { margin-top:8px; font-size:12.5px; color:var(--muted); }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:18px 20px; box-shadow:0 1px 2px rgb(0 0 0 / .04); }
  .read { display:flex; align-items:center; gap:10px; font-weight:600; padding:10px 12px; border-radius:10px; background:var(--teal0); color:var(--teal9); margin-bottom:14px; min-height:44px; }
  .read.done { background:#ecfdf5; color:var(--ok); }
  .read.warn { background:#fffbeb; color:var(--bad); }
  .read small { font-weight:400; color:var(--muted); margin-left:auto; text-align:right; }
  .spin { width:16px; height:16px; border-radius:50%; border:3px solid var(--teal1); border-top-color:var(--teal); animation:s 0.8s linear infinite; flex:none; }
  @keyframes s { to { transform:rotate(360deg); } }
  label { display:block; font-size:13px; font-weight:600; color:var(--muted); margin:12px 0 5px; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chip { font-size:13px; padding:5px 11px; border-radius:999px; border:1px solid var(--line); color:var(--muted); background:#fff; transition:all .35s; }
  .chip.on { background:var(--teal); border-color:var(--teal); color:#fff; font-weight:600; transform:scale(1.06); }
  .input, .textarea { border:1px solid var(--line); border-radius:10px; padding:10px 12px; background:#fff; min-height:44px; }
  .textarea { min-height:92px; }
  .ph { color:#a8a29e; }
  .conf { display:flex; align-items:center; gap:10px; margin-top:14px; font-size:13px; color:var(--muted); min-height:20px; }
  .bar { flex:1; height:8px; border-radius:99px; background:var(--line); overflow:hidden; }
  .bar i { display:block; height:100%; width:0; background:var(--teal); transition:width .8s ease; }
  .note { margin-top:12px; font-size:13.5px; color:var(--teal9); background:var(--teal0); border-radius:10px; padding:9px 12px; min-height:38px; }
  .actions { display:flex; justify-content:flex-end; gap:10px; margin-top:14px; }
  .btn { padding:9px 16px; border-radius:10px; font-weight:600; font-size:14px; border:1px solid var(--line); }
  .btn.primary { background:var(--teal); color:#fff; border-color:var(--teal); }
  .pill { display:inline-block; font-size:12px; font-weight:600; padding:3px 9px; border-radius:99px; background:#fef3c7; color:#92400e; margin-left:8px; vertical-align:middle; }
  .two { display:grid; grid-template-columns:1fr 1fr; gap:18px; }
  @media (max-width: 860px) { .two { grid-template-columns: 1fr; } }
  .two img { width:100%; border-radius:16px; border:1px solid var(--line); display:block; }
  table { width:100%; border-collapse:collapse; font-size:14.5px; }
  th, td { text-align:left; padding:9px 10px; border-bottom:1px solid var(--line); vertical-align:middle; }
  th { font-size:12.5px; color:var(--muted); text-transform:uppercase; letter-spacing:.5px; }
  td img { width:64px; height:48px; object-fit:cover; border-radius:8px; display:block; }
  .ok { color:var(--ok); font-weight:700; } .no { color:var(--bad); font-weight:700; }
  .big { display:flex; gap:28px; flex-wrap:wrap; margin:6px 0 18px; }
  .big div { background:var(--teal0); border-radius:14px; padding:12px 18px; }
  .big b { display:block; font-size:30px; color:var(--teal9); line-height:1.1; }
  .big span { font-size:13px; color:var(--muted); }
  footer { max-width:1180px; margin:0 auto; padding:0 28px 28px; font-size:12px; color:var(--muted); }
  .auto .scene { min-height: calc(100vh - 120px); border-top:0; }
  .auto .two img { width:auto; max-width:100%; max-height:calc(100vh - 250px); margin:0 auto; aspect-ratio:auto; object-fit:contain; }
  .dots { display:flex; gap:6px; margin-bottom:10px; }
  .dots i { width:26px; height:5px; border-radius:9px; background:var(--line); }
  .dots i.on { background:var(--teal); }
  .honest { font-size:12.5px; color:var(--muted); margin-top:10px; }
</style>
</head>
<body>
<header class="top"><div class="brand"><span class="logo">&#8962;</span> Aangan</div><div class="tag">AI demo &middot; real photos, real Gemini answers</div></header>
<main id="stage"></main>
<footer id="foot"></footer>
<script>
const DATA = __DATA__;
const q = new URLSearchParams(location.search);
const AUTO = q.has("autoplay");
const ONLY = q.has("scene") ? Number(q.get("scene")) : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const secs = (ms) => (ms / 1000).toFixed(1) + " s";
const labelOf = (k) => (DATA.categories.find((c) => c.key === k) || {}).label || k;
const ACCEPT = { plumbing: ["plumbing", "water_supply", "civil"], housekeeping: ["housekeeping", "garden", "pest_control"], electrical: ["electrical"], civil: ["civil", "plumbing"] };
const verdict = (c) => {
  const r = c.result;
  if (!r) return { ok: false, text: "no answer" };
  if (c.expected === "none") return { ok: !r.isIssue, text: r.isIssue ? labelOf(r.category) : "no problem seen" };
  return { ok: r.isIssue && (ACCEPT[c.expected] || [c.expected]).includes(r.category), text: r.isIssue ? labelOf(r.category) : "no problem seen" };
};
const expectedText = (c) => (c.expected === "none" ? "no problem" : labelOf(c.expected));

const scenes = [];
DATA.cases.forEach((c, i) => scenes.push({ kind: "photo", c: c, n: i + 1 }));
if (DATA.payment) scenes.push({ kind: "payment", p: DATA.payment });
if (DATA.report) scenes.push({ kind: "report", r: DATA.report });
scenes.push({ kind: "summary" });

const dots = (i) => '<div class="dots">' + scenes.map((_, j) => '<i class="' + (j === i ? "on" : "") + '"></i>').join("") + "</div>";

function photoHTML(s, i) {
  const c = s.c;
  const src = c.source ? 'Photo: "' + esc(c.source.title) + '" &middot; ' + esc(c.source.licence) + " &middot; Wikimedia Commons" : "Photo from Wikimedia Commons";
  return '<section class="scene" data-i="' + i + '">' + dots(i) +
    '<h1>Report a problem with a photo</h1><p class="sub">Photo ' + s.n + " of " + DATA.cases.length + " &middot; a real photograph, read by the AI the way the app reads a resident's photo</p>" +
    '<div class="grid"><figure><img src="' + esc(c.photo) + '" alt=""><figcaption>' + src + "</figcaption></figure>" +
    '<div class="card"><div class="read" id="read' + i + '"><span class="spin"></span>Reading the photo&hellip;</div>' +
    "<label>What kind of problem?</label><div class=\"chips\" id=\"chips" + i + '">' + DATA.categories.map((k) => '<span class="chip" data-k="' + k.key + '">' + esc(k.label) + "</span>").join("") + "</div>" +
    '<label>Title</label><div class="input" id="title' + i + '"><span class="ph">The AI fills this in</span></div>' +
    "<label>What's wrong</label><div class=\"textarea\" id=\"desc" + i + '"><span class="ph">The AI fills this in</span></div>' +
    '<div class="conf" id="conf' + i + '"></div><div class="note" id="note' + i + '"></div>' +
    '<div class="actions"><span class="btn">Change anything</span><span class="btn primary">Send report</span></div></div></div>' +
    '<p class="honest">The form look is Aangan\'s; the category, title, description, confidence and time are the AI\'s real answer.</p></section>';
}

async function fillPhoto(s, i, animate) {
  const c = s.c, r = c.result;
  const $ = (id) => document.getElementById(id + i);
  const read = $("read");
  if (animate) await sleep(1500);
  if (!r) {
    read.className = "read warn"; read.innerHTML = "The AI didn't answer in time<small>The form works without it: you type it yourself</small>";
    $("note").textContent = "Nothing was filled in. Reporting a problem never depends on the AI."; return;
  }
  read.className = "read done"; read.innerHTML = "&#10003; Read the photo<small>Gemini answered in " + secs(c.ms) + "</small>";
  if (!r.isIssue) {
    $("title").innerHTML = '<span class="ph">Nothing filled in</span>'; $("desc").innerHTML = '<span class="ph">Nothing filled in</span>';
    $("note").textContent = "No maintenance problem seen in this photo, so nothing was suggested. The resident can still describe it themselves."; return;
  }
  const chip = document.querySelector("#chips" + i + ' [data-k="' + r.category + '"]'); if (chip) chip.classList.add("on");
  const pct = Math.round((r.confidence || 0) * 100);
  $("conf").innerHTML = '<span>Confidence</span><div class="bar"><i></i></div><b>' + pct + "%</b>";
  const setBar = () => { const el = document.querySelector("#conf" + i + " .bar i"); if (el) el.style.width = pct + "%"; };
  if (animate) {
    await sleep(500);
    $("title").textContent = ""; for (const ch of r.title) { $("title").textContent += ch; await sleep(28); }
    $("desc").textContent = ""; for (const ch of r.description) { $("desc").textContent += ch; await sleep(11); }
    await sleep(60); setBar();
  } else { $("title").textContent = r.title; $("desc").textContent = r.description; setBar(); }
  $("note").textContent = "Aangan filled this in from the photo. The resident checks it, changes anything, then sends.";
}

function paymentHTML(s, i) {
  return '<section class="scene" data-i="' + i + '">' + dots(i) + '<h1>Pay by UPI: the screenshot fills in the UTR<span class="pill">Screenshot drawn for this demo</span></h1>' +
    '<p class="sub">There are no real UPI screens to test with yet, so this one is drawn from text. The reading is real.</p>' +
    '<div class="grid"><figure><img src="' + esc(s.p.photo) + '" alt="" style="aspect-ratio:auto"></figure><div class="card"><div class="read" id="pread"><span class="spin"></span>Reading the screenshot&hellip;</div>' +
    '<label>UTR (12 digits)</label><div class="input" id="putr"><span class="ph">&nbsp;</span></div><label>Amount</label><div class="input" id="pamt"><span class="ph">&nbsp;</span></div>' +
    '<label>Paid to</label><div class="input" id="ppayee"><span class="ph">&nbsp;</span></div><div class="note" id="pnote"></div></div></div></section>';
}
async function fillPayment(s, i, animate) {
  const p = s.p, r = p.result;
  if (animate) await sleep(1400);
  const read = document.getElementById("pread");
  if (!r) { read.className = "read warn"; read.innerHTML = "The AI didn't answer<small>The resident types the UTR</small>"; return; }
  read.className = "read done"; read.innerHTML = "&#10003; Read the screenshot<small>Gemini answered in " + secs(p.ms) + "</small>";
  document.getElementById("putr").textContent = r.utr || "not found";
  document.getElementById("pamt").textContent = r.amountPaise == null ? "not found" : "₹" + (r.amountPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });
  document.getElementById("ppayee").textContent = r.payeeName || r.payeeVpa || "not shown";
  document.getElementById("pnote").textContent = "The treasurer still checks the bank statement before confirming. The AI only saves the typing, and a wrong payee is flagged.";
}

function reportHTML(s, i) {
  const r = s.r;
  return '<section class="scene" data-i="' + i + '">' + dots(i) + "<h1>The monthly report, as a picture to share</h1>" +
    '<p class="sub">' + esc(r.society || "Demo society") + " &middot; " + esc(r.month || "") + ". Built from the society's real ledger by the same code the app runs; \"Checked\" appears only when every figure matches the books.</p>" +
    '<div class="two"><figure><img src="' + esc(r.en) + '" alt=""><figcaption>English</figcaption></figure>' + (r.te ? '<figure><img src="' + esc(r.te) + '" alt=""><figcaption>Telugu (draft wording, awaiting a native reviewer)</figcaption></figure>' : "") + "</div></section>";
}

function summaryHTML(i) {
  const rows = DATA.cases.map((c) => { const v = verdict(c); return "<tr><td><img src=\"" + esc(c.photo) + "\" alt=\"\"></td><td>" + esc(expectedText(c)) + "</td><td>" + esc(v.text) + "</td><td>" + esc(c.result ? c.result.title : "") + "</td><td>" + secs(c.ms) + "</td><td class=\"" + (v.ok ? "ok" : "no") + "\">" + (v.ok ? "&#10003;" : "&#10007;") + "</td></tr>"; }).join("");
  const right = DATA.cases.filter((c) => verdict(c).ok).length;
  const avg = DATA.cases.reduce((a, c) => a + c.ms, 0) / Math.max(1, DATA.cases.length);
  const falseAlarms = DATA.cases.filter((c) => c.expected === "none" && c.result && c.result.isIssue).length;
  return '<section class="scene" data-i="' + i + '">' + dots(i) + "<h1>What the AI did on these photos</h1><p class=\"sub\">Every answer, including any miss. These are the few shown here; a broader run on 24 real photos is in the project notes.</p>" +
    '<div class="big"><div><b>' + right + " of " + DATA.cases.length + "</b><span>matched what a careful person would pick</span></div><div><b>" + secs(avg) + "</b><span>average time to read a photo</span></div><div><b>" + falseAlarms + "</b><span>false alarms on photos with no problem</span></div></div>" +
    "<table><thead><tr><th></th><th>A person would say</th><th>The AI said</th><th>The AI's title</th><th>Time</th><th></th></tr></thead><tbody>" + rows + "</tbody></table></section>";
}

const html = (s, i) => (s.kind === "photo" ? photoHTML(s, i) : s.kind === "payment" ? paymentHTML(s, i) : s.kind === "report" ? reportHTML(s, i) : summaryHTML(i));
const fill = (s, i, animate) => (s.kind === "photo" ? fillPhoto(s, i, animate) : s.kind === "payment" ? fillPayment(s, i, animate) : Promise.resolve());

(async () => {
  const stage = document.getElementById("stage");
  document.getElementById("foot").innerHTML = "Captured " + esc((DATA.capturedAt || "").slice(0, 16).replace("T", " ")) + " UTC. Photos: Wikimedia Commons, each under its own licence (credited under the photo). The report pictures come from Aangan's demo society, not a real one.";
  if (AUTO) {
    document.body.classList.add("auto");
    for (let i = 0; i < scenes.length; i++) {
      stage.innerHTML = html(scenes[i], i);
      await fill(scenes[i], i, true);
      await sleep(scenes[i].kind === "report" ? 5500 : scenes[i].kind === "summary" ? 6000 : 2800);
    }
    window.__done = true;
    return;
  }
  const list = ONLY == null ? scenes.map((s, i) => [s, i]) : [[scenes[ONLY], ONLY]];
  stage.innerHTML = list.map(([s, i]) => html(s, i)).join("");
  for (const [s, i] of list) await fill(s, i, false);
  window.__done = true;
})();
</script>
</body>
</html>
`;

writeFileSync(join(dir, "index.html"), page.replace("__DATA__", () => JSON.stringify(data).replace(/</g, "\\u003c")));
console.log(`Wrote ${join(dir, "index.html")} with ${data.cases.length} photos${data.payment ? ", a payment screenshot" : ""}${data.report ? " and the report pictures" : ""}.`);
