import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { complaintPhotoPrompt, getGemini, parsePhotoClassification, PHOTO_MODELS, withTimeout } from "../src";

// Speed experiment for photo reading (next-steps plan, "reduce the time Gemini takes"): the same real photos sent four ways
// to the first photo model, timed. Variants: the app's current 768 px, a smaller 512 px, Gemini's low media resolution
// (fewer image tokens), and both. Prints median times and the category each variant chose, so a faster variant that
// changes the answers is visible. Information only: it never fails on speed. Skipped unless LIVE_AI=1, GEMINI_API_KEY and
// AI_SAMPLE_PHOTOS are set and AI_SPEED=1 (the "ai-speed" mode of the AI live check sets them). About 12 requests.

const run = process.env.LIVE_AI === "1" && !!process.env.GEMINI_API_KEY && !!process.env.AI_SAMPLE_PHOTOS && process.env.AI_SPEED === "1";

const categories = [
  { key: "plumbing", label: "Plumbing / leak" },
  { key: "electrical", label: "Electrical" },
  { key: "lift", label: "Lift" },
  { key: "water_supply", label: "Water supply" },
  { key: "housekeeping", label: "Cleaning / garbage" },
  { key: "security", label: "Security" },
  { key: "parking", label: "Parking" },
  { key: "garden", label: "Garden" },
  { key: "pest_control", label: "Pest control" },
  { key: "civil", label: "Civil / seepage / cracks" },
  { key: "noise", label: "Noise / neighbours" },
  { key: "other", label: "Something else" },
];
const keys = categories.map((c) => c.key);
const PHOTOS = ["plumbing__leaking-pipe__1", "housekeeping__garbage__1", "civil__cracked-wall__1"];
const VARIANTS = [
  { name: "768px (today)", px: 768, low: false },
  { name: "512px", px: 512, low: false },
  { name: "768px + low resolution", px: 768, low: true },
  { name: "512px + low resolution", px: 512, low: true },
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? NaN;

describe.skipIf(!run)("photo reading speed, by image size and resolution", () => {
  it("times each variant on the same photos", async () => {
    const dir = process.env.AI_SAMPLE_PHOTOS!;
    const prompt = complaintPhotoPrompt(categories);
    const results: Record<string, { ms: number[]; said: string[] }> = {};
    for (const v of VARIANTS) results[v.name] = { ms: [], said: [] };

    for (const photo of PHOTOS) {
      const file = join(dir, `${photo}.jpg`);
      if (!existsSync(file)) continue;
      const source = readFileSync(file);
      for (let rep = 0; rep < 1; rep++) {
        for (const v of VARIANTS) {
          const jpeg = await sharp(source).rotate().resize(v.px, v.px, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
          await sleep(3000); // stay under a free-tier per-minute limit
          const started = Date.now();
          try {
            const res = await withTimeout(
              getGemini().models.generateContent({
                model: PHOTO_MODELS[0],
                contents: [{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: jpeg.toString("base64") } }, { text: prompt }] }],
                config: {
                  responseMimeType: "application/json",
                  temperature: 0.2,
                  maxOutputTokens: 2048,
                  ...(v.low ? { mediaResolution: "MEDIA_RESOLUTION_LOW" as never } : {}),
                },
              }),
              30_000,
              `speed ${v.name}`,
            );
            const ms = Date.now() - started;
            const parsed = parsePhotoClassification(res.text ?? "", keys);
            results[v.name]!.ms.push(ms);
            results[v.name]!.said.push(`${photo.split("__")[0]}→${parsed ? parsed.category : "unparsed"}`);
            console.log(`SPEED ${v.name} ${photo.split("__")[0]}: ${(ms / 1000).toFixed(1)} s → ${parsed ? parsed.category : "unparsed"}`);
          } catch (e) {
            console.log(`${v.name} ${photo}: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
            results[v.name]!.said.push(`${photo.split("__")[0]}→error`);
          }
        }
      }
    }

    console.log("SPEED RESULTS (model " + PHOTO_MODELS[0] + ")");
    for (const [name, r] of Object.entries(results)) {
      console.log(`${name.padEnd(26)} median ${(median(r.ms) / 1000).toFixed(1)} s · min ${(Math.min(...r.ms) / 1000).toFixed(1)} s · max ${(Math.max(...r.ms) / 1000).toFixed(1)} s · n=${r.ms.length} · ${r.said.join(", ")}`);
    }
    expect(Object.values(results).some((r) => r.ms.length > 0)).toBe(true);
  }, 1_200_000);
});
