import { palette } from "@aangan/ui";
import type { Translate } from "@/lib/i18n";
import { REPORT_FONT_FAMILY } from "@/lib/report-fonts";
import type { ReportView } from "@/lib/report";

// The monthly report as a 1080×1350 picture to forward on WhatsApp (board review §6.1: "a report worth sharing").
// Plain flexbox only: the renderer (next/og) understands no grid. Colours are the printed palette, not theme tokens,
// because a picture has no light or dark mode.

export const REPORT_PICTURE_SIZE = { width: 1080, height: 1350 } as const;

const ink = palette.stone900;
const muted = "#57534E";
const line = "#E7E5E4";
const warn = "#92400E";

const TILES: ReportView["stats"][number]["key"][] = ["collected", "spent", "fund", "owed"];

export function ReportPicture({ view, t }: { view: ReportView; t: Translate }) {
  const tiles = TILES.map((k) => view.stats.find((s) => s.key === k)!);
  const spend = view.spend.slice(0, 4);

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: palette.teal900, padding: 48, fontFamily: REPORT_FONT_FAMILY }}>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, background: palette.white, borderRadius: 32, padding: "44px 56px", color: ink, overflow: "hidden" }}>
        <div style={{ display: "flex", flexShrink: 0, fontSize: 26, fontWeight: 700, letterSpacing: 3, color: palette.teal700 }}>{t("report.brand").toUpperCase()}</div>
        <div style={{ display: "flex", flexShrink: 0, fontSize: 48, fontWeight: 700, marginTop: 6 }}>{view.society}</div>
        <div style={{ display: "flex", flexShrink: 0, fontSize: 32, color: muted, marginTop: 6 }}>{`${t("report.title")} · ${view.monthLabel}`}</div>

        <div style={{ display: "flex", flexShrink: 0, flexWrap: "wrap", marginTop: 22 }}>
          {tiles.map((s, i) => (
            <div key={s.key} style={{ display: "flex", width: "50%", paddingRight: i % 2 === 0 ? 12 : 0, paddingLeft: i % 2 === 1 ? 12 : 0, paddingBottom: 14 }}>
              <div style={{ display: "flex", flexDirection: "column", flex: 1, background: "#F0FDFA", borderRadius: 24, padding: "16px 26px" }}>
                <div style={{ display: "flex", fontSize: 26, color: muted }}>{s.label}</div>
                <div style={{ display: "flex", fontSize: 46, fontWeight: 700, marginTop: 0, color: palette.teal900 }}>{s.value}</div>
                <div style={{ display: "flex", fontSize: 22, color: muted, marginTop: 4 }}>{s.note}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexShrink: 0, fontSize: 30, fontWeight: 700 }}>{t("report.spendTitle")}</div>
        <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, marginTop: 6 }}>
          {spend.length === 0 && <div style={{ display: "flex", fontSize: 26, color: muted, padding: "12px 0" }}>{t("report.spendEmpty")}</div>}
          {spend.map((s) => (
            <div key={s.key} style={{ display: "flex", flexDirection: "column", padding: "6px 0", borderBottom: `2px solid ${line}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
                <span>{`${s.label} · ${s.percent}%`}</span>
                <span style={{ fontWeight: 700 }}>{s.amount}</span>
              </div>
              <div style={{ display: "flex", height: 10, background: line, borderRadius: 5, marginTop: 6 }}>
                <div style={{ display: "flex", width: `${Math.max(s.percent, 2)}%`, height: 10, background: palette.teal700, borderRadius: 5 }} />
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, marginTop: 16 }}>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700 }}>{t("report.complaintsTitle")}</div>
          <div style={{ display: "flex", fontSize: 28, marginTop: 6 }}>{view.complaints ? view.complaints.line : t("report.complaintsNone")}</div>
          {view.complaints?.rating && <div style={{ display: "flex", fontSize: 24, color: muted, marginTop: 4 }}>{view.complaints.rating}</div>}
        </div>

        <div style={{ display: "flex", flex: 1 }} />
        <div style={{ display: "flex", flexShrink: 0, alignItems: "center", fontSize: 23, color: view.checked ? palette.teal900 : warn, fontWeight: 700 }}>
          <div style={{ display: "flex", width: 16, height: 16, borderRadius: 8, background: view.checked ? palette.teal700 : "#D97706", marginRight: 12 }} />
          <span>{view.checked ? t("report.checked") : t("report.notChecked")}</span>
        </div>
        <div style={{ display: "flex", flexShrink: 0, fontSize: 21, color: muted, marginTop: 8 }}>{t("report.footer")}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 24, fontSize: 28, fontWeight: 700, color: palette.white, letterSpacing: 2 }}>Aangan</div>
    </div>
  );
}
