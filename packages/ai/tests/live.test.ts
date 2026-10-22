import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  answerResidentQuestion,
  classifyComplaintPhoto,
  draftCommitteeNotice,
  getGemini,
  PHOTO_MODELS,
  readExpenseBill,
  readPaymentScreenshot,
  triageComplaint,
  withTimeout,
} from "../src";

// LIVE checks of the real Gemini services (next-steps plan E1). Skipped unless LIVE_AI=1 and GEMINI_API_KEY is set, so
// `npm test` and CI never call the API. Run it from GitHub: Actions → "AI live check" (uses the GEMINI_API_KEY secret),
// or locally: LIVE_AI=1 GEMINI_API_KEY=… npx vitest run tests/live.test.ts (in packages/ai).
// It answers "is each AI service up right now?": the two models the features use answer a one-word prompt, each feature
// returns a valid, parsed answer for a small made-up input, and (when AI_SAMPLE_PHOTOS=<folder> is set, as the workflow
// does with real photos from Wikimedia Commons) each photo is classified and scored. For a precise measurement put your
// own anonymised complaint photos (.jpg) in a folder; name them <category>__<topic>__<n>.jpg to have them scored.
// Nothing here is sent anywhere but Gemini, and no resident data is used.

const live = process.env.LIVE_AI === "1" && !!process.env.GEMINI_API_KEY;
const today = new Date().toISOString().slice(0, 10);

/** A small JPEG of some text, drawn from SVG: stands in for a screenshot or a bill. */
async function textImage(lines: string[]): Promise<string> {
  const rows = lines.map((l, i) => `<text x="24" y="${52 + i * 40}" font-family="sans-serif" font-size="26" fill="#111">${l}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${80 + lines.length * 40}"><rect width="100%" height="100%" fill="#fff"/>${rows}</svg>`;
  return (await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer()).toString("base64");
}

// The categories the app really offers (ticket_categories, migration 0003). The photo test must offer all of them: with
// only a few, a garbage photo can't be called "Cleaning / garbage" and the honest answer becomes "other".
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

// Google sometimes answers 503 ("high demand") or 429 (quota) for one model for a while; the app copes by trying the next
// model, so one busy model is a warning here. Each model gets one retry. The check fails only when no model in a group
// answers: neither of the two models the features use.
describe.skipIf(!live)("Gemini is reachable, model by model", () => {
  const ask = async (model: string): Promise<{ ok: boolean; note: string }> => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const started = Date.now();
      try {
        const res = await withTimeout(getGemini().models.generateContent({ model, contents: "Reply with the single word: ready" }), 20_000, model);
        if ((res.text ?? "").length > 0) return { ok: true, note: `ok in ${Date.now() - started} ms${attempt > 1 ? " (second try)" : ""}` };
        return { ok: false, note: "empty answer" };
      } catch (e) {
        const msg = e instanceof Error ? e.message.slice(0, 120) : String(e);
        if (attempt === 2) return { ok: false, note: msg };
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    return { ok: false, note: "no answer" };
  };
  const group = async (label: string, models: readonly string[]) => {
    const results = await Promise.all(
      [...new Set(models)].map(async (m) => {
        const r = await ask(m);
        console.log(`${r.ok ? "OK  " : "WARN"} ${label} ${m}: ${r.note}`);
        // A visible annotation on the run page when a model features rely on didn't answer: half an outage stays green.
        if (!r.ok && label === "used by features") console.log(`::warning title=AI model not answering::${m}: ${r.note}`);
        return [m, r] as const;
      }),
    );
    return results.some(([, r]) => r.ok);
  };

  // Every feature reads through the hedged pair in PHOTO_MODELS (hedge.ts), so those are the models that matter: at least
  // one must answer, and a WARN on the other means the safety net is thinner today.
  it("at least one of the models the features use answers", async () => {
    expect(await group("used by features", PHOTO_MODELS)).toBe(true);
  }, 120_000);
});

describe.skipIf(!live)("each AI feature returns a valid answer", () => {
  it("reads a payment screenshot (UTR, amount)", async () => {
    const jpegBase64 = await textImage(["Payment successful", "Paid to Lakeview Residency", "Rs. 4,125.00", "UPI Ref No: 432112345678", `${today}`]);
    const r = await readPaymentScreenshot({ jpegBase64, today, budgetMs: 30_000 });
    console.log("payment screenshot →", JSON.stringify(r));
    expect(r).not.toBeNull();
    expect(r?.utr).toBe("432112345678");
    expect(r?.amountPaise).toBe(412_500);
  }, 60_000);

  it("reads an expense bill", async () => {
    const jpegBase64 = await textImage(["Sri Lakshmi Electricals", "Tax Invoice", "Lift cable repair", "Total: Rs. 2,350.00", `Date: ${today}`]);
    const r = await readExpenseBill({
      jpegBase64,
      categories: [{ key: "repairs", label: "Repairs" }, { key: "other", label: "Other" }],
      today,
      budgetMs: 30_000,
    });
    console.log("expense bill →", JSON.stringify(r));
    expect(r).not.toBeNull();
  }, 60_000);

  it("classifies a complaint photo (path works; accuracy needs real photos, see AI_SAMPLE_PHOTOS)", async () => {
    const jpegBase64 = (await sharp({ create: { width: 320, height: 240, channels: 3, background: "#7a8691" } }).jpeg().toBuffer()).toString("base64");
    const r = await classifyComplaintPhoto({ jpegBase64, categories, budgetMs: 30_000 });
    console.log("complaint photo (blank test image) →", JSON.stringify(r));
    expect(r).not.toBeNull();
  }, 60_000);

  // Files are named `<expected>__<topic>__<n>.jpg` (scripts/fetch-sample-photos.mjs does this); any other name is classified
  // and printed without being scored. `none` means the photo shows no problem. A category counts as right when it is the
  // expected one or a close neighbour a committee would accept (a pipe leak could be plumbing or water supply).
  const ACCEPT: Record<string, string[]> = {
    plumbing: ["plumbing", "water_supply", "civil"],
    housekeeping: ["housekeeping", "garden", "pest_control"],
    electrical: ["electrical"],
    civil: ["civil", "plumbing"],
  };
  const MIN_MATCH_RATE = 0.5;

  // Shown as skipped (not as a pass) when there is no folder, so a run without photos can't look like one that scored them.
  it.skipIf(!process.env.AI_SAMPLE_PHOTOS)("classifies real photos of problems, when a folder is given", async () => {
    const dir = process.env.AI_SAMPLE_PHOTOS!;
    const files = readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f));
    expect(files.length).toBeGreaterThan(0);
    const rows: string[] = [];
    let scored = 0;
    let right = 0;
    let unanswered = 0;
    for (const f of files) {
      const jpegBase64 = (await sharp(readFileSync(join(dir, f))).rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()).toString("base64");
      await new Promise((r) => setTimeout(r, 4000)); // stay under a free-tier per-minute limit
      const started = Date.now();
      const r = await classifyComplaintPhoto({ jpegBase64, categories, budgetMs: 30_000 });
      const expected = f.includes("__") ? f.split("__")[0] : null;
      let verdict = "";
      if (!r) {
        unanswered++;
        verdict = "NO ANSWER";
      } else if (expected === "none") {
        scored++;
        const ok = !r.isIssue;
        if (ok) right++;
        verdict = `${ok ? "RIGHT" : "WRONG"} (expected no problem; said ${r.isIssue ? r.category : "no problem"})`;
      } else if (expected && ACCEPT[expected]) {
        scored++;
        const ok = r.isIssue && ACCEPT[expected].includes(r.category);
        if (ok) right++;
        verdict = `${ok ? "RIGHT" : "WRONG"} (expected ${expected}; said ${r.isIssue ? r.category : "no problem"})`;
      } else verdict = `${r.isIssue ? r.category : "no problem"} (not scored)`;
      rows.push(`${f}: ${verdict} · "${r?.title ?? ""}" · ${Date.now() - started} ms`);
    }
    console.log(`sample photos: ${right} of ${scored} scored photos right\n${rows.join("\n")}`);
    expect(unanswered).toBe(0);
    if (scored >= 4) expect(right / scored).toBeGreaterThanOrEqual(MIN_MATCH_RATE);
  }, 900_000);

  it("triages a hazardous complaint as urgent and flags safety", async () => {
    const r = await triageComplaint({
      complaint: { title: "Sparks from the lift panel", description: "Sparks and a burning smell from the lift panel in Block B.", category: "electrical", area: "Block B lobby" },
      staff: [{ id: "s1", name: "Ramesh", role: "Electrician" }],
      budgetMs: 30_000,
    });
    console.log("triage →", JSON.stringify(r));
    expect(r).not.toBeNull();
    expect(r?.safety).toBe(true);
    expect(["high", "urgent"]).toContain(r?.severity);
  }, 60_000);

  it("answers a resident's question from the society's facts, and doesn't invent", async () => {
    const facts = "Maintenance is Rs. 3,000 a month, due on the 10th. The clubhouse can be booked from the Amenities page.";
    const known = await answerResidentQuestion({ societyName: "Lakeview Residency", facts, question: "When is maintenance due?", budgetMs: 30_000 });
    const unknown = await answerResidentQuestion({ societyName: "Lakeview Residency", facts, question: "What is the name of the security guard at night?", budgetMs: 30_000 });
    console.log("helpdesk known →", JSON.stringify(known), "\nhelpdesk unknown →", JSON.stringify(unknown));
    expect(known?.found).toBe(true);
    expect(known?.answer).toMatch(/10/);
    expect(unknown?.found).toBe(false);
  }, 90_000);

  it("drafts a committee notice, in English and in Telugu", async () => {
    const en = await draftCommitteeNotice({ societyName: "Lakeview Residency", notes: "Water supply off on Saturday 10am to 2pm for tank cleaning", budgetMs: 30_000 });
    const te = await draftCommitteeNotice({ societyName: "Lakeview Residency", notes: "Water supply off on Saturday 10am to 2pm for tank cleaning", telugu: true, budgetMs: 30_000 });
    console.log("notice en →", JSON.stringify(en), "\nnotice te →", JSON.stringify(te));
    expect(en).not.toBeNull();
    expect(te).not.toBeNull();
    expect(/[ఀ-౿]/.test(`${te?.title}${te?.body}`)).toBe(true);
  }, 90_000);
});

// A hint about billing, never a verdict: Google doesn't expose the tier through the API (the authoritative place is
// AI Studio: Get API key → the key's project → "Usage tier"). Free-tier projects hit 429 RESOURCE_EXHAUSTED at a low
// request rate; paid projects don't at this volume. 60 tiny requests at once, to the lightest model the features use.
describe.skipIf(!live)("billing signal (information only)", () => {
  it("does a burst of 60 requests get rate limited?", async () => {
    const model = PHOTO_MODELS[0];
    const outcomes = await Promise.all(
      Array.from({ length: 60 }, async () => {
        try {
          await withTimeout(getGemini().models.generateContent({ model, contents: "Reply with the single word: ok" }), 40_000, "burst");
          return "ok";
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          return /429|RESOURCE_EXHAUSTED/i.test(msg) ? "429" : /503|UNAVAILABLE/i.test(msg) ? "503" : "other";
        }
      }),
    );
    const count = (k: string) => outcomes.filter((o) => o === k).length;
    const signal = count("429") > 0 ? "RATE LIMITED at 60 requests: the key's project looks like the FREE tier (or a very low tier)" : count("ok") >= 55 ? "no rate limit at 60 requests: consistent with a paid tier (not proof)" : "inconclusive (too many other errors)";
    console.log(`BILLING SIGNAL for ${model}: ok ${count("ok")}, 429 ${count("429")}, 503 ${count("503")}, other ${count("other")} → ${signal}`);
  }, 120_000);
});
