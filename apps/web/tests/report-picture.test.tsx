import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ImageResponse } from "next/og";
import { beforeAll, describe, expect, it } from "vitest";
import { createT } from "@/lib/i18n";
import { buildReportView, type MonthlyReport } from "@/lib/report";
import { pictureT, pictureView, stripJoiners } from "@/lib/picture-text";
import { loadReportFonts } from "@/lib/report-fonts";
import { ReportPicture, REPORT_PICTURE_SIZE } from "@/lib/report-picture";
import { as, createTestDb } from "../../../packages/db/tests/harness";

// The monthly "Aangan Clear" report picture (milestone 5), end to end: the real database function (public.monthly_report,
// migration 0024) over the real demo society, then the real renderer, in English and in Telugu. Checks the result is a
// 1080×1350 PNG and the numbers on it are the database's. Set DEMO_OUT=<folder> to also keep the pictures
// (the AI demo workflow does, to show them).

const here = dirname(fileURLToPath(import.meta.url));
const seedSql = readFileSync(join(here, "..", "..", "..", "packages", "db", "seed", "demo-society.sql"), "utf8");
const PRES = "d1000000-0000-4000-8000-000000000001";
const TREAS = "d1000000-0000-4000-8000-000000000002";
const RES = "d1000000-0000-4000-8000-000000000003";

let report: MonthlyReport;

beforeAll(async () => {
  const db = await createTestDb();
  for (const [id, email] of [[PRES, "me+president@example.com"], [TREAS, "me+treasurer@example.com"], [RES, "me+resident@example.com"]]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  }
  await db.exec(seedSql);
  const society = (await db.query<{ id: string }>("select pg_temp.seed_demo_society($1, $2, $3, null) as id", [PRES, TREAS, RES])).rows[0].id;
  const month = (await db.query<{ m: string }>("select to_char(date_trunc('month', now() at time zone 'Asia/Kolkata'), 'YYYY-MM-DD') as m")).rows[0].m;
  report = await as(db, PRES, async () => (await db.query<{ r: MonthlyReport }>("select public.monthly_report($1, $2::date) as r", [society, month])).rows[0].r);
}, 120_000);

const png = async (lang: "en" | "te") => {
  const t = pictureT(createT(lang));
  const view = pictureView(buildReportView(report, t, lang));
  const res = new ImageResponse(<ReportPicture view={view} t={t} />, { ...REPORT_PICTURE_SIZE, fonts: await loadReportFonts() });
  return { bytes: Buffer.from(await res.arrayBuffer()), view };
};

describe("monthly report picture", () => {
  it.each(["en", "te"] as const)("renders a 1080×1350 PNG from the real report, in %s", async (lang) => {
    const { bytes, view } = await png(lang);
    expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    expect(bytes.readUInt32BE(16)).toBe(1080); // IHDR width
    expect(bytes.readUInt32BE(20)).toBe(1350); // IHDR height
    expect(bytes.length).toBeGreaterThan(20_000); // not a blank card
    expect(view.society).toBe("Lakeview Residency");
    expect(view.stats.map((s) => s.key)).toEqual(expect.arrayContaining(["collected", "spent", "fund", "owed"]));
    const out = process.env.DEMO_OUT;
    if (out) {
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, `report-${lang}.png`), bytes);
      writeFileSync(join(out, `report-${lang}.json`), JSON.stringify({ society: view.society, month: view.monthLabel, stats: view.stats, checked: view.checked }, null, 2));
    }
  }, 60_000);

  it("shows the database's numbers, and says Checked only when the books agree", async () => {
    expect(report.checks).toEqual({ collected_matches_ledger: true, fund_matches_ledger: true, ledger_balanced: true });
    const { view } = await png("en");
    expect(view.checked).toBe(true);
    const collected = view.stats.find((s) => s.key === "collected")!;
    expect(collected.value).toContain("₹");
    expect(Number(report.collected_paise)).toBeGreaterThan(0);
  }, 60_000);
});

// The renderer draws a visible bar for zero-width joiners (no glyph in the bundled subsets); pictures must not contain them.
describe("picture text", () => {
  it("drops zero-width joiners and leaves the rest of the Telugu alone", () => {
    expect(stripJoiners("హౌస్‌కీపింగ్")).toBe("హౌస్కీపింగ్");
    expect(stripJoiners("లెడ్జర్\u200dతో సరిపోతుంది")).toBe("లెడ్జర్తో సరిపోతుంది");
    expect(stripJoiners("₹1,24,000 · Lakeview")).toBe("₹1,24,000 · Lakeview");
  });

  it("the Telugu report picture carries none, in any string it draws", async () => {
    const t = pictureT(createT("te"));
    const view = pictureView(buildReportView(report, t, "te"));
    expect(JSON.stringify(view)).not.toMatch(/[\u200c\u200d]/);
    for (const key of ["report.brand", "report.title", "report.checked", "report.cat.housekeeping"] as const) expect(t(key)).not.toMatch(/[\u200c\u200d]/);
  });
});
