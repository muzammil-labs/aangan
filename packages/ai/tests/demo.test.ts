import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { classifyComplaintPhoto, readPaymentScreenshot } from "../src";

// Captures what the real AI answers for the demo (scripts/build-ai-demo.mjs turns it into a page, screenshots and a video).
// Skipped unless DEMO_OUT, AI_SAMPLE_PHOTOS, LIVE_AI=1 and GEMINI_API_KEY are all set; the AI demo workflow sets them.
// Each photo goes through the same steps as in the app: re-encoded without metadata, at most 768 px, JPEG quality 75, then the same
// classifyComplaintPhoto call with the same 12 categories. The answers and times printed here are the real ones.

const out = process.env.DEMO_OUT;
const photos = process.env.AI_SAMPLE_PHOTOS;
const ready = !!out && !!photos && process.env.LIVE_AI === "1" && !!process.env.GEMINI_API_KEY;

// The categories the app really offers (ticket_categories, migration 0003).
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

// One photo of each kind, in the order they are shown; a name that isn't in the folder is skipped.
const PICKS = [
  "plumbing__leaking-pipe__1",
  "housekeeping__garbage__1",
  "civil__cracked-wall__1",
  "electrical__exposed-wiring__1",
  "none__corridor__1",
];

describe.skipIf(!ready)("AI demo capture", () => {
  it("classifies real photos and a payment screenshot, and keeps the answers", async () => {
    mkdirSync(join(out!, "photos"), { recursive: true });
    const sources = existsSync(join(photos!, "sources.json")) ? JSON.parse(readFileSync(join(photos!, "sources.json"), "utf8")) : {};
    const cases: unknown[] = [];

    for (const name of PICKS) {
      const file = join(photos!, `${name}.jpg`);
      if (!existsSync(file)) continue;
      const jpeg = await sharp(readFileSync(file)).rotate().resize(768, 768, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer(); // exactly what classifyPhoto sends
      await sharp(jpeg).resize(900, 675, { fit: "cover" }).jpeg({ quality: 80 }).toFile(join(out!, "photos", `${name}.jpg`));
      await new Promise((r) => setTimeout(r, 4000)); // stay under a free-tier per-minute limit
      const started = Date.now();
      const result = await classifyComplaintPhoto({ jpegBase64: jpeg.toString("base64"), categories }); // default 8 s budget, as in the app
      const ms = Date.now() - started;
      console.log(`${name}: ${JSON.stringify(result)} in ${ms} ms`);
      cases.push({ file: name, expected: name.split("__")[0], photo: `photos/${name}.jpg`, result, ms, source: sources[`${name}.jpg`] ?? null });
    }
    expect(cases.length).toBeGreaterThan(0);

    // A payment screenshot. There are no real UPI screens to use yet, so this one is drawn from text (and shown as such).
    const today = new Date().toISOString().slice(0, 10);
    const lines = ["Payment successful", "Paid to Lakeview Residency", "Rs. 4,125.00", "UPI Ref No: 432112345678", today];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${80 + lines.length * 40}"><rect width="100%" height="100%" fill="#fff"/>${lines.map((l, i) => `<text x="24" y="${52 + i * 40}" font-family="sans-serif" font-size="26" fill="#111">${l}</text>`).join("")}</svg>`;
    const shot = await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
    writeFileSync(join(out!, "photos", "payment.jpg"), shot);
    const started = Date.now();
    const payment = await readPaymentScreenshot({ jpegBase64: shot.toString("base64"), today, budgetMs: 30_000 });
    const paymentMs = Date.now() - started;
    console.log(`payment screenshot: ${JSON.stringify(payment)} in ${paymentMs} ms`);

    writeFileSync(join(out!, "capture.json"), JSON.stringify({ capturedAt: new Date().toISOString(), categories, cases, payment: { photo: "photos/payment.jpg", result: payment, ms: paymentMs, synthetic: true } }, null, 2));
  }, 300_000);
});
