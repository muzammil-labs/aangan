#!/usr/bin/env node
// Downloads a few real photographs of the problems residents report, for the AI live check
// (.github/workflows/ai-live.yml, packages/ai/tests/live.test.ts): `node scripts/fetch-sample-photos.mjs <folder>`.
// Photos come from Wikimedia Commons (freely licensed; the log prints each title and page so the source and licence
// can be read). Each file is named `<expected>__<topic>__<n>.jpg`, where <expected> is the complaint category a
// careful person would pick, or `none` for a photo with no problem in it. Search results change over time, so the
// live check scores them loosely; for a precise measurement use your own society's photos (AI_SAMPLE_PHOTOS).
// Needs internet (GitHub's runners have it); no keys.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: node scripts/fetch-sample-photos.mjs <folder>");
  process.exit(1);
}
mkdirSync(dir, { recursive: true });

// expected category, topic (used in the file name), Commons search. `filetype:bitmap` keeps drawings and logos out.
const TOPICS = [
  ["plumbing", "leaking-pipe", "leaking water pipe"],
  ["plumbing", "burst-pipe", "burst pipe water"],
  ["housekeeping", "garbage", "overflowing garbage bin street"],
  ["housekeeping", "garbage-pile", "pile of garbage rubbish dump"],
  ["electrical", "hanging-wires", "tangled electrical wires wall building"],
  ["electrical", "meter-box", "electricity meter box"],
  ["electrical", "exposed-wiring", "exposed wiring"],
  ["civil", "wall-damp", "mould on wall damp ceiling room"],
  ["civil", "wall-damage", "water damaged wall ceiling"],
  ["civil", "cracked-wall", "cracked wall building"],
  ["none", "corridor", "apartment building corridor"],
  ["none", "hallway", "hallway interior"],
];
const PER_TOPIC = 2;
const headers = { "User-Agent": "AanganLiveCheck/1.0 (https://github.com/muzammil-labs/aangan; AI live check)" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bad = /engraving|pictures of|landscape|\(18\d\d\)|\(19[0-4]\d\)|railway|railroad|tram|trolley|obus|overhead|catenary|diagram|map|logo|icon|flag|coat of arms|drawing|painting|illustration|poster|screenshot|sketch/i;

async function search(q) {
  const url =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "12",
      gsrsearch: `${q} filetype:bitmap`, prop: "imageinfo", iiprop: "url|mime|size|extmetadata", iiurlwidth: "1024",
    });
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`search "${q}" → ${res.status}`);
  const pages = Object.values((await res.json()).query?.pages ?? {});
  return pages
    .map((p) => ({ title: p.title, info: p.imageinfo?.[0] }))
    .filter(({ title, info }) => info && info.mime === "image/jpeg" && info.thumburl && info.width >= 700 && info.height >= 500 && !bad.test(title))
    .slice(0, PER_TOPIC);
}

let saved = 0;
const sources = {}; // file -> where it came from, for credit (most licences require it)
for (const [expected, topic, q] of TOPICS) {
  try {
    const found = await search(q);
    let n = 0;
    for (const { title, info } of found) {
      await sleep(400);
      const img = await fetch(info.thumburl, { headers });
      if (!img.ok) {
        console.log(`skip ${title}: ${img.status}`);
        continue;
      }
      const bytes = Buffer.from(await img.arrayBuffer());
      if (bytes.length < 20_000) continue;
      n++;
      const file = `${expected}__${topic}__${n}.jpg`;
      writeFileSync(join(dir, file), bytes);
      saved++;
      const licence = info.extmetadata?.LicenseShortName?.value ?? "licence: see page";
      sources[file] = { title: title.replace(/^File:/, ""), licence, page: info.descriptionurl };
      console.log(`saved ${file} ← ${title} (${licence}) ${info.descriptionurl}`);
    }
    if (n === 0) console.log(`nothing usable for "${q}"`);
  } catch (e) {
    console.log(`topic ${topic} failed: ${e instanceof Error ? e.message : e}`);
  }
  await sleep(400);
}
writeFileSync(join(dir, "sources.json"), JSON.stringify(sources, null, 2));
console.log(`${saved} photos in ${dir}`);
process.exit(saved > 0 ? 0 : 1);
