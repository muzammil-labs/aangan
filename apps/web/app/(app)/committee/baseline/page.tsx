import type { Metadata } from "next";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { getT } from "@/lib/i18n-server";
import { dateLabel } from "@/lib/money";
import { BaselineForm, type Baseline } from "./baseline-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("cm.home.baselineTitle") };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The last three full months, in India time: the usual window a committee can reconstruct from its register. */
function lastThreeMonths(): { start: string; end: string } {
  const [y, m] = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).split("-").map(Number);
  return { start: iso(new Date(Date.UTC(y!, m! - 4, 1))), end: iso(new Date(Date.UTC(y!, m! - 1, 0))) };
}

export default async function BaselinePage() {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  const billing = can("billing.manage");
  const { data } = billing
    ? await supabase
        .from("society_baselines")
        .select("period_start, period_end, invoices_raised, paid_by_due_date, complaints_raised, median_days_to_fix, source, updated_at")
        .eq("society_id", society.id)
        .maybeSingle<Baseline & { updated_at: string }>()
    : { data: null };

  return (
    <div className="space-y-6">
      <PageHeader title={t("setup.baselineTitle")} description={society.name} />
      <CommitteeTabs />
      <section className="space-y-4 rounded-xl border bg-card p-5">
        <p className="max-w-prose text-sm text-muted-foreground">{t("setup.baselineIntro")}</p>
        {!billing ? (
          <p className="text-sm">{t("setup.onlyBilling")}</p>
        ) : (
          <>
            {data && <p className="text-sm text-muted-foreground">{t("setup.lastSaved", { date: dateLabel(data.updated_at) })}</p>}
            <BaselineForm
              initial={data}
              defaults={lastThreeMonths()}
              labels={{
                periodStart: t("setup.periodStart"),
                periodEnd: t("setup.periodEnd"),
                invoices: t("setup.invoices"),
                paid: t("setup.paid"),
                complaints: t("setup.complaints"),
                medianDays: t("setup.medianDays"),
                source: t("setup.source"),
                sourceHint: t("setup.sourceHint"),
                save: t("setup.save"),
                saving: t("setup.saving"),
                saved: t("setup.saved"),
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
