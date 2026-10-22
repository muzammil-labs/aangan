#!/usr/bin/env node
// Films and photographs the AI demo page: `node scripts/record-ai-demo.mjs <folder>` (after scripts/build-ai-demo.mjs).
// Writes into <folder>:
//   screenshots/overview.png          every scene stacked
//   screenshots/scene-N-<kind>.png    each scene on its own, in its final state
//   screenshots/phone-scene-1.png     the first scene on a phone-sized screen
//   aangan-ai-demo.webm               the walkthrough played in real time (and .mp4 when ffmpeg is installed)
// Uses Playwright's Chromium; no network, no keys.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const dir = resolve(process.argv[2] ?? "");
if (!process.argv[2] || !existsSync(join(dir, "index.html"))) {
  console.error("Usage: node scripts/record-ai-demo.mjs <folder with index.html>");
  process.exit(1);
}
const url = (q = "") => `${pathToFileURL(join(dir, "index.html")).href}${q}`;
const shots = join(dir, "screenshots");
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();

// Screenshots.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const ready = async (u) => {
    await page.goto(u);
    await page.waitForFunction("window.__done === true", null, { timeout: 60_000 });
    await page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))));
  };
  await ready(url());
  const kinds = await page.evaluate(() => [...document.querySelectorAll(".scene")].map((s) => (s.querySelector("table") ? "summary" : s.querySelector(".two") ? "report" : s.querySelector("#pread") ? "payment" : "photo")));
  await page.screenshot({ path: join(shots, "overview.png"), fullPage: true });
  for (let i = 0; i < kinds.length; i++) {
    await ready(url(`?scene=${i}&static=1`));
    await page.screenshot({ path: join(shots, `scene-${i + 1}-${kinds[i]}.png`), fullPage: true });
  }
  await ctx.close();

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p2 = await phone.newPage();
  await p2.goto(url("?scene=0&static=1"));
  await p2.waitForFunction("window.__done === true", null, { timeout: 60_000 });
  await p2.screenshot({ path: join(shots, "phone-scene-1.png"), fullPage: true });
  await phone.close();
  console.log(`Screenshots: overview + ${kinds.length} scenes + phone`);
}

// The video: the walkthrough, one scene at a time, in real time.
{
  const tmp = join(dir, "video-tmp");
  rmSync(tmp, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 920 }, recordVideo: { dir: tmp, size: { width: 1280, height: 920 } } });
  const page = await ctx.newPage();
  await page.goto(url("?autoplay=1"));
  await page.waitForFunction("window.__done === true", null, { timeout: 240_000 });
  await page.waitForTimeout(800);
  const video = page.video();
  await page.close();
  await ctx.close();
  const webm = join(dir, "aangan-ai-demo.webm");
  renameSync(await video.path(), webm);
  rmSync(tmp, { recursive: true, force: true });
  console.log(`Video: ${webm}`);
  try {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", join(dir, "aangan-ai-demo.mp4")]);
    console.log("Also wrote aangan-ai-demo.mp4");
  } catch {
    console.log("ffmpeg not available; only the .webm was written.");
  }
}
await browser.close();
