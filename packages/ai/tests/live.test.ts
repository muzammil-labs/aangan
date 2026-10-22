import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  answerResidentQuestion,
  classifyComplaintPhoto,
  draftCommitteeNotice,
  FALLBACK_MODELS,
  getGemini,
  DEFAULT_MODEL,
  PHOTO_MODELS,
  readExpenseBill,
  readPaymentScreenshot,
  triageComplaint,
  withTimeout,
} from "../src";

// LIVE checks of the real Gemini services (next-steps plan E1). Skipped unless LIVE_AI=1 and GEMINI_API_KEY is set, so
// `npm test` and CI never call the API. Run it from GitHub: Actions → "AI live check" (uses the GEMINI_API_KEY secret),
// or locally: LIVE_AI=1 GEMINI_API_KEY=… npx vitest run tests/live.test.ts (in packages/ai).
// It answers "is each AI service up right now?": every model in the ladder answers a one-word prompt, and each feature
// returns a valid, parsed answer for a small made-up input. It does NOT measure accuracy on real photos; for that put
// anonymised complaint photos (.jpg) in a folder and set AI_SAMPLE_PHOTOS=<folder>: each is classified and printed.
// Nothing here is sent anywhere but Gemini, and no resident data is used.

const live = process.env.LIVE_AI === "1" && !!process.env.GEMINI_API_KEY;
const today = new Date().toISOString().slice(0, 10);

/** A small JPEG of some text, drawn from SVG: stands in for a screenshot or a bill. */
async function textImage(lines: string[]): Promise<string> {
  const rows = lines.map((l, i) => `<text x="24" y="${52 + i * 40}" font-family="sans-serif" font-size="26" fill="#111">${l}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${80 + lines.length * 40}"><rect width="100%" height="100%" fill="#fff"/>${rows}</svg>`;
  return (await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer()).toString("base64");
}

const categories = [
  { key: "plumbing", label: "Plumbing / leak" },
  { key: "electrical", label: "Electrical" },
  { key: "lift", label: "Lift" },
  { key: "other", label: "Something else" },
];

// Google sometimes answers 503 ("high demand") or 429 (quota) for one model for a while; the app copes by trying the next
// model, so one busy model is a warning here. Each model gets one retry. The check fails only when no model in a group
// answers: nothing in the text ladder, or neither photo model.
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
        return [m, r] as const;
      }),
    );
    return results.some(([, r]) => r.ok);
  };

  // Every feature reads through the hedged pair in PHOTO_MODELS (hedge.ts), so those are the models that matter: at least
  // one must answer, and a WARN on the other means the safety net is thinner today. The older ladder (DEFAULT_MODEL and
  // FALLBACK_MODELS) isn't called by any feature; it is listed for information only and never fails the run.
  it("at least one of the models the features use answers", async () => {
    expect(await group("used by features", PHOTO_MODELS)).toBe(true);
  }, 120_000);

  it("the unused ladder models, for information only", async () => {
    await group("unused ladder (info)", [DEFAULT_MODEL, ...FALLBACK_MODELS].filter((m) => !(PHOTO_MODELS as readonly string[]).includes(m)));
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

  it("classifies the real sample photos, when a folder is given", async () => {
    const dir = process.env.AI_SAMPLE_PHOTOS;
    if (!dir) return;
    const files = readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f));
    expect(files.length).toBeGreaterThan(0);
    const rows: string[] = [];
    for (const f of files) {
      const jpegBase64 = (await sharp(readFileSync(join(dir, f))).rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()).toString("base64");
      const started = Date.now();
      const r = await classifyComplaintPhoto({ jpegBase64, categories, budgetMs: 30_000 });
      rows.push(`${f}: ${r ? `${r.isIssue ? r.category : "no problem"} (${r.confidence}) "${r.title}"` : "NO ANSWER"} in ${Date.now() - started} ms`);
    }
    console.log(`sample photos\n${rows.join("\n")}`);
    expect(rows.some((r) => r.includes("NO ANSWER"))).toBe(false);
  }, 600_000);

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
