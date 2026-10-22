import type { Metadata } from "next";
import { Alert } from "@aangan/ui";
import { formatRupees } from "@aangan/core";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { todayIst } from "@/lib/dues";
import { getT } from "@/lib/i18n-server";
import { dateLabel } from "@/lib/money";
import { DecideChangeForm, ProposeChangeForm, RecordFundForm, SignOffFundForm } from "./fund-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("cm.home.fundTitle") };
}

type Fund = {
  amount_paise: number; as_of: string; recorded_by: string; signed_off_at: string | null; recorder: { full_name: string } | null;
  // A proposed correction to the signed figure (0042); the signed figure stays in force until a different member approves it.
  pending_amount_paise: number | null; pending_as_of: string | null; pending_reason: string | null; pending_by: string | null; proposer: { full_name: string } | null;
};

/** 500000 → "5000" and 50050 → "500.50", for the form's amount box. */
const rupeesText = (paise: number) => `${Math.floor(paise / 100)}${paise % 100 ? `.${String(paise % 100).padStart(2, "0")}` : ""}`;

/**
 * The money in the society's bank account at the start of a day (migration 0040). One member records it, a second signs it
 * off against the bank statement; only then do the monthly report and the Transparency page start their fund from it.
 */
export default async function OpeningFundPage() {
  const { supabase, user, society, can } = await requireCommittee();
  const t = await getT();
  const billing = can("billing.manage");
  const { data } = billing
    ? await supabase
        .from("opening_funds")
        .select("amount_paise, as_of, recorded_by, signed_off_at, pending_amount_paise, pending_as_of, pending_reason, pending_by, recorder:profiles!opening_funds_recorded_by_fkey(full_name), proposer:profiles!opening_funds_pending_by_fkey(full_name)")
        .eq("society_id", society.id)
        .maybeSingle<Fund>()
    : { data: null };
  const mine = data?.recorded_by === user.id;

  return (
    <div className="space-y-6">
      <PageHeader title={t("openingFund.title")} description={society.name} />
      <CommitteeTabs />
      <section className="space-y-4 rounded-xl border bg-card p-5">
        <p className="max-w-prose text-sm text-muted-foreground">{t("openingFund.intro")}</p>
        {!billing ? (
          <p className="text-sm">{t("setup.onlyBilling")}</p>
        ) : data?.signed_off_at ? (
          <div className="space-y-2">
            <Alert variant="success">
              <span className="font-medium">{t("openingFund.signedTitle")}.</span>{" "}
              {t("openingFund.signed", { amount: formatRupees(Number(data.amount_paise)), date: dateLabel(data.as_of) })}
            </Alert>
            <p className="text-sm text-muted-foreground">{t("openingFund.locked")}</p>

            {data.pending_by && data.pending_amount_paise !== null && data.pending_as_of && (
              <div className="space-y-3 rounded-lg border bg-brand-soft/40 p-4">
                <p className="text-sm">
                  {t("openingFund.changePending", {
                    name: data.proposer?.full_name ?? "—",
                    amount: formatRupees(Number(data.pending_amount_paise)),
                    date: dateLabel(data.pending_as_of),
                    reason: data.pending_reason ?? "",
                  })}
                </p>
                {data.pending_by === user.id ? (
                  <p className="text-sm text-muted-foreground">{t("openingFund.changePendingYours")}</p>
                ) : (
                  <DecideChangeForm approve={t("openingFund.changeApprove")} reject={t("openingFund.changeReject")} working={t("openingFund.changeDeciding")} />
                )}
              </div>
            )}

            <h3 className="pt-2 text-sm font-semibold">{t("openingFund.changeTitle")}</h3>
            <ProposeChangeForm
              initial={{ rupees: rupeesText(Number(data.amount_paise)), asOf: data.as_of }}
              today={todayIst()}
              labels={{
                amount: t("openingFund.amount"),
                amountHint: t("openingFund.amountHint"),
                asOf: t("openingFund.asOf"),
                reason: t("openingFund.changeReason"),
                reasonHint: t("openingFund.changeReasonHint"),
                save: t("openingFund.changeSave"),
                saving: t("openingFund.changeSaving"),
                saved: t("openingFund.changeSaved"),
              }}
            />
          </div>
        ) : (
          <>
            {data && (
              <div className="space-y-3 rounded-lg border bg-brand-soft/40 p-4">
                <p className="text-sm">
                  {t("openingFund.waiting", {
                    amount: formatRupees(Number(data.amount_paise)),
                    date: dateLabel(data.as_of),
                    name: data.recorder?.full_name ?? "—",
                  })}
                </p>
                {mine ? (
                  <p className="text-sm text-muted-foreground">{t("openingFund.waitingYours")}</p>
                ) : (
                  <SignOffFundForm label={t("openingFund.signOff")} pendingLabel={t("openingFund.signingOff")} />
                )}
              </div>
            )}
            <RecordFundForm
              initial={data ? { rupees: rupeesText(Number(data.amount_paise)), asOf: data.as_of } : null}
              today={todayIst()}
              labels={{
                amount: t("openingFund.amount"),
                amountHint: t("openingFund.amountHint"),
                asOf: t("openingFund.asOf"),
                save: t("openingFund.save"),
                saving: t("openingFund.saving"),
                saved: t("openingFund.saved"),
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
