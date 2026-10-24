import type { SupabaseClient } from "@supabase/supabase-js";
import { formatRupees, shareOf } from "@aangan/core";
import { percent } from "@/lib/today";
import { dateFormats } from "@/lib/dues";
import type { Locale, Translate } from "@/lib/i18n";
import { vendorCategoryLabel } from "@/lib/vendors";

// The monthly "Aangan Clear" report (public.monthly_report, migration 0024) and the words around it. The numbers
// are the database's; this file only arranges them for the page and the picture, which share it so they never differ.

export type MonthlyReport = {
  society: string;
  month: string;
  is_current: boolean;
  collected_paise: number;
  billed_paise: number;
  billed_paid_paise: number;
  spent_paise: number;
  spent_by_category: { category: string; spent_paise: number }[];
  // 'bank': started from a signed-off bank balance (0040). 'since_joining': collected minus spent since Aangan began.
  // Absent on a database that hasn't run 0040 yet, which means the same as 'since_joining'.
  fund_basis?: "bank" | "since_joining";
  fund_start_paise: number;
  fund_end_paise: number;
  owed_paise: number;
  advance_paise: number;
  flats_owing: number;
  complaints: { raised: number; fixed: number; on_time: number; avg_rating: number | null };
  contracts: { name: string; category: string; amc_end: string; contract_paise: number | null }[];
  checks: { collected_matches_ledger: boolean; fund_matches_ledger: boolean; ledger_balanced: boolean };
};

export async function getMonthlyReport(supabase: SupabaseClient, societyId: string, monthStart: string): Promise<MonthlyReport | null> {
  const { data, error } = await supabase.rpc("monthly_report", { p_society: societyId, p_month: monthStart });
  if (error || !data) return null;
  return data as MonthlyReport;
}

export type ReportView = {
  society: string;
  monthLabel: string;
  stats: { key: "collected" | "billed" | "spent" | "fund" | "owed"; label: string; value: string; note: string }[];
  spend: { key: string; label: string; amount: string; percent: number }[];
  complaints: { line: string; rating: string | null } | null;
  contracts: { name: string; category: string; until: string }[];
  checked: boolean;
};

const CATEGORY_KEYS = ["electricity", "water", "security", "housekeeping", "lift_amc", "repairs", "garden", "insurance", "salaries", "events", "legal", "other"] as const;
type CategoryKey = (typeof CATEGORY_KEYS)[number];
const categoryLabel = (t: Translate, key: string) => t(`report.cat.${(CATEGORY_KEYS as readonly string[]).includes(key) ? (key as CategoryKey) : "other"}`);

/** Everything the page and the picture print, as ready-to-show text in one language. */
export function buildReportView(r: MonthlyReport, t: Translate, locale: Locale): ReportView {
  const fmt = dateFormats(locale);
  const month = fmt.month(r.month);
  const shares = shareOf(r.spent_by_category.map((c) => Number(c.spent_paise)));
  const rate = percent(r.billed_paid_paise, r.billed_paise);
  const c = r.complaints;
  const checked = r.checks.collected_matches_ledger && r.checks.fund_matches_ledger && r.checks.ledger_balanced;

  return {
    society: r.society,
    monthLabel: r.is_current ? t("report.monthSoFar", { month }) : month,
    stats: [
      { key: "collected", label: t("report.collected"), value: formatRupees(r.collected_paise), note: t("report.collectedNote") },
      {
        key: "billed",
        label: t("report.billed"),
        value: formatRupees(r.billed_paise),
        note: r.billed_paise > 0
          ? t("report.billedNote", { paid: formatRupees(r.billed_paid_paise), billed: formatRupees(r.billed_paise), rate })
          : t("report.billedNone"),
      },
      { key: "spent", label: t("report.spent"), value: formatRupees(r.spent_paise), note: t("report.spentNote") },
      // Only a signed-off bank balance may be called the society's fund; without one this is collected minus spent.
      r.fund_basis === "bank"
        ? { key: "fund", label: t("report.fund"), value: formatRupees(r.fund_end_paise), note: t("report.fundNote", { start: formatRupees(r.fund_start_paise) }) }
        : { key: "fund", label: t("report.fundSince"), value: formatRupees(r.fund_end_paise), note: t("report.fundSinceNote") },
      {
        key: "owed",
        label: t("report.owed"),
        value: r.owed_paise > 0 ? formatRupees(r.owed_paise) : t("report.owedNone"),
        note: t("report.owedNote", { count: r.flats_owing, advance: formatRupees(r.advance_paise) }),
      },
    ],
    spend: r.spent_by_category.map((s, i) => ({
      key: s.category,
      label: categoryLabel(t, s.category),
      amount: formatRupees(Number(s.spent_paise)),
      percent: shares[i] ?? 0,
    })),
    complaints:
      c.raised === 0 && c.fixed === 0
        ? null
        : {
            line: t("report.complaintsLine", { raised: c.raised, fixed: c.fixed, onTime: c.on_time }),
            rating: c.avg_rating ? t("report.complaintsRating", { rating: c.avg_rating }) : null,
          },
    contracts: r.contracts.map((v) => ({ name: v.name, category: vendorCategoryLabel(t, v.category), until: t("report.contractLine", { date: fmt.date(v.amc_end) }) })),
    checked,
  };
}
