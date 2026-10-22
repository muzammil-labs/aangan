import { ImageResponse } from "next/og";
import { formatRupees, flatLabel } from "@aangan/core";
import { palette } from "@aangan/ui";
import { dateFormats } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { pictureT } from "@/lib/picture-text";
import { loadReportFonts, REPORT_FONT_FAMILY } from "@/lib/report-fonts";
import { loadReceipt } from "@/lib/receipts";
import { createClient } from "@/lib/supabase/server";

// The receipt as a picture to forward on WhatsApp (board review §6.1: "a receipt worth forwarding").
// Read with the person's own session, so row-level security decides who can see it. Drawn in the person's language,
// with the same bundled Noto fonts as the monthly report picture (lib/report-fonts.ts), because the renderer's
// default fonts have no Telugu.

const ink = palette.stone900;
const muted = "#57534E";
const line = "#E7E5E4";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const r = await loadReceipt(supabase, id);
  if (!r) return new Response("Not found", { status: 404 });

  const [baseT, locale] = await Promise.all([getT(), getLocale()]);
  const t = pictureT(baseT);
  const fmt = dateFormats(locale);
  const date = fmt.date(r.received_on);
  const method = t(`receiptPicture.methods.${r.method}`);
  const rows: [string, number][] = [
    ...(r.arrears_paise > 0 ? [[t("receipt.arrears"), r.arrears_paise] as [string, number]] : []),
    ...r.allocations.map((a): [string, number] => [
      a.invoice?.kind === "maintenance" && a.invoice.period
        ? t("dues.maintenanceFor", { month: fmt.month(a.invoice.period) })
        : t("receiptPicture.charge", { number: a.invoice?.number ?? "" }),
      a.amount_paise,
    ]),
    ...(r.advance_paise > 0 ? [[t("receiptPicture.advance"), r.advance_paise] as [string, number]] : []),
  ];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: palette.teal900, padding: 48, fontFamily: REPORT_FONT_FAMILY }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, background: palette.white, borderRadius: 32, padding: 56, color: ink }}>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: locale === "en" ? 4 : 0, color: palette.teal700 }}>{t("receipt.title").toUpperCase()}</div>
          <div style={{ display: "flex", fontSize: 52, fontWeight: 700, marginTop: 16 }}>{r.society?.name ?? ""}</div>
          <div style={{ display: "flex", fontSize: 30, color: muted, marginTop: 12 }}>{`${r.receipt_number} · ${date}`}</div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: 56, background: "#F0FDFA", borderRadius: 24, padding: 40 }}>
            <div style={{ display: "flex", fontSize: 30, color: muted }}>{t("receiptPicture.receivedFrom", { flat: flatLabel(r.unit), method })}</div>
            <div style={{ display: "flex", fontSize: 96, fontWeight: 700, marginTop: 8, color: palette.teal900 }}>{formatRupees(r.amount_paise)}</div>
            {r.utr && <div style={{ display: "flex", fontSize: 28, color: muted, marginTop: 8 }}>{t("receipt.utr", { utr: r.utr.utr })}</div>}
          </div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: 40 }}>
            {rows.map(([label, amount], i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 32, padding: "20px 0", borderBottom: `2px solid ${line}` }}>
                <span>{label}</span>
                <span>{formatRupees(amount)}</span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flex: 1 }} />
          <div style={{ display: "flex", fontSize: 24, color: muted }}>{t("receiptPicture.footer")}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 28, fontSize: 28, fontWeight: 700, color: palette.white, letterSpacing: 2 }}>Aangan</div>
      </div>
    ),
    { width: 1080, height: 1350, fonts: await loadReportFonts(), headers: { "Cache-Control": "private, no-store" } },
  );
}
