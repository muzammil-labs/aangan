import { ImageResponse } from "next/og";
import { isFutureMonth, parseReportMonth } from "@aangan/core";
import { createT } from "@/lib/i18n";
import { buildReportView, getMonthlyReport } from "@/lib/report";
import { ReportPicture, REPORT_PICTURE_SIZE } from "@/lib/report-picture";
import { pictureT, pictureView } from "@/lib/picture-text";
import { loadReportFonts } from "@/lib/report-fonts";
import { requireSociety } from "@/lib/society";
import { todayIst } from "@/lib/dues";

// The monthly report as a picture to forward on WhatsApp, in English or Telugu (?lang=te). Read with the person's own
// session, so only members of the society get it; the numbers are the database's (migration 0024).

export async function GET(req: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  const monthStart = parseReportMonth(month);
  if (!monthStart || isFutureMonth(monthStart, todayIst())) return new Response("Not found", { status: 404 });

  const { supabase, society } = await requireSociety();
  if (!society) return new Response("Not found", { status: 404 });
  const report = await getMonthlyReport(supabase, society.id, monthStart);
  if (!report) return new Response("Not found", { status: 404 });

  const lang = new URL(req.url).searchParams.get("lang") === "te" ? "te" : "en";
  const t = pictureT(createT(lang));
  const view = pictureView(buildReportView(report, t, lang));

  return new ImageResponse(<ReportPicture view={view} t={t} />, {
    ...REPORT_PICTURE_SIZE,
    fonts: await loadReportFonts(),
    headers: { "Cache-Control": "private, no-store" },
  });
}
