import type { Metadata } from "next";
import Link from "next/link";
import { SubmitButton } from "@/components/app/submit-button";
import { formatRupees, flatLabel } from "@aangan/core";
import { cn } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { billStatus, dateFormats, todayIst } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { toggleRule } from "./actions";
import { ChargeForm, RuleForm, RunForm, UpiForm } from "./forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("cm.billing.title") };
}

const PAGE = 50;
const MOST = 1000;

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { supabase, society, can } = await requireCommittee();
  const billing = can("billing.manage");
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const fmt = dateFormats(locale);
  const today = todayIst();
  // How many recent invoices to show: 50 to start, "Show more" adds 50 each time (one extra row is fetched to know if more exist).
  const asked = Number.parseInt((await searchParams).n ?? "", 10);
  const shown = Number.isFinite(asked) ? Math.min(Math.max(asked, PAGE), MOST) : PAGE;

  const [{ data: soc }, { data: rules }, { data: invoices }, { data: units }] = await Promise.all([
    supabase.from("societies").select("upi_id, upi_payee_name").eq("id", society.id).single(),
    supabase.from("billing_rules").select("id, name, method, amount_paise, due_day, active").eq("society_id", society.id).order("created_at"),
    billing || can("payments.confirm")
      ? supabase.from("invoices").select("id, number, period, kind, due_date, total_paise, paid_paise, status, unit:units(number, block:blocks(name))").eq("society_id", society.id).order("issued_at", { ascending: false }).limit(shown + 1)
      : Promise.resolve({ data: [] }),
    supabase.from("units").select("id, number, block:blocks(name)").eq("society_id", society.id).order("number"),
  ]);
  const hasMore = (invoices ?? []).length > shown;
  const visibleInvoices = (invoices ?? []).slice(0, shown);
  const unitOptions = ((units ?? []) as unknown as { id: string; number: string; block: { name: string } | null }[])
    .map((u) => ({ id: u.id, label: flatLabel(u) }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));

  return (
    <div className="space-y-6">
      <PageHeader title={t("cm.billing.title")} description={t("cm.billing.description")} />
      <CommitteeTabs />

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">{t("cm.billing.whereTitle")}</h2>
        {can("society.manage") ? (
          <UpiForm upi={soc?.upi_id ?? null} payee={soc?.upi_payee_name ?? null} />
        ) : (
          <p className="text-sm">{soc?.upi_id ?? t("cm.billing.notSet")}</p>
        )}
        <p className="text-xs text-muted-foreground">{t("cm.billing.upiNote")}</p>
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">{t("cm.billing.rulesTitle")}</h2>
        <ul className="divide-y text-sm">
          {(rules ?? []).length === 0 && <li className="py-2 text-muted-foreground">{t("cm.billing.rulesEmpty")}</li>}
          {(rules ?? []).map((r) => (
            <li key={r.id as string} className={cn("flex items-center justify-between gap-3 py-3", !r.active && "text-muted-foreground line-through")}>
              <span>
                <span className="font-medium">{r.name as string}</span> ·{" "}
                {t(r.method === "per_sqft" ? "cm.billing.perSqft" : "cm.billing.perFlat", { amount: formatRupees(Number(r.amount_paise)) })} · {t("cm.billing.dueDay", { day: r.due_day as number })}
              </span>
              {billing && (
                <form action={toggleRule}>
                  <input type="hidden" name="id" value={r.id as string} />
                  <input type="hidden" name="active" value={r.active ? "0" : "1"} />
                  <SubmitButton variant="outline" size="sm">{r.active ? t("cm.billing.stop") : t("cm.billing.resume")}</SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
        {billing && <RuleForm />}
      </section>

      {billing && (
        <>
          <section className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{t("cm.billing.issueTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("cm.billing.issueIntro")}</p>
            <RunForm />
          </section>
          <section className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{t("cm.billing.oneOffTitle")}</h2>
            <ChargeForm units={unitOptions} />
          </section>
        </>
      )}

      {visibleInvoices.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">{t("cm.billing.recentTitle")}</h2>
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {(visibleInvoices as unknown as { id: string; number: string; period: string | null; due_date: string; total_paise: number; paid_paise: number; status: string; unit: { number: string; block: { name: string } | null } | null }[]).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 p-4">
                <span>
                  <span className="font-medium">{flatLabel(i.unit)}</span> · {i.period ? fmt.month(i.period) : t("dues.oneOff")}
                  <span className="block text-xs text-muted-foreground">{i.number}</span>
                </span>
                <span className="text-end">
                  <span className="block tabular-nums">{formatRupees(i.total_paise)}</span>
                  {(() => {
                    const chip = billStatus(i.status, i.due_date, today);
                    return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", chip.style)}>{t(`dues.status.${chip.key}`)}</span>;
                  })()}
                </span>
              </li>
            ))}
          </ul>
          {hasMore && (
            <Link href={`?n=${Math.min(shown + PAGE, MOST)}`} scroll={false} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline">
              {t("cm.billing.showMore")}
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
