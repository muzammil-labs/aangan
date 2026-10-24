import type { Metadata } from "next";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { dateFormats } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { loadOpeningBalances } from "@/lib/opening-balances";
import { ImportForm } from "./import-form";
import { flatLabel, formatRupees } from "@aangan/core";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("cm.flats.title") };
}

type Unit = { id: string; number: string; area_sqft: number | null; block: { name: string } | null };

export default async function FlatsPage() {
  const { supabase, society, can } = await requireCommittee();
  const billing = can("billing.manage");
  const [{ data }, t, locale, balances] = await Promise.all([
    supabase.from("units").select("id, number, area_sqft, block:blocks(name, sort_order)").eq("society_id", society.id).order("number"),
    getT(),
    getLocale(),
    billing ? loadOpeningBalances(supabase, society.id) : Promise.resolve([]),
  ]);
  const units = ((data ?? []) as unknown as Unit[]).sort((a, b) =>
    flatLabel(a).localeCompare(flatLabel(b), "en", { numeric: true }),
  );
  const fmt = dateFormats(locale);
  const net = balances.reduce((s, b) => s + b.amountPaise, 0);
  const amountText = (paise: number) =>
    paise < 0 ? t("setup.advance", { amount: formatRupees(-paise) }) : t("setup.due", { amount: formatRupees(paise) });

  return (
    <div className="space-y-6">
      <PageHeader title={t("cm.flats.title")} description={t("cm.flats.count", { count: units.length, society: society.name })} />
      <CommitteeTabs />

      {can("society.manage") && (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">{t("cm.flats.importTitle")}</h2>
          <ol className="list-decimal space-y-1 ps-5 text-sm text-muted-foreground">
            <li>
              <a href="/committee/flats/template" className="text-primary underline">{t("cm.flats.step1Link")}</a>{t("cm.flats.step1Rest")}
            </li>
            <li>{t("cm.flats.step2Pre")}<strong>{t("cm.flats.step2Bold")}</strong></li>
            <li>{t("cm.flats.step3")}</li>
          </ol>
          <ImportForm />
        </section>
      )}

      <section className="rounded-xl border bg-card">
        {units.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">{t("cm.flats.none")}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-px bg-border sm:grid-cols-6">
            {units.map((u) => (
              <li key={u.id} className="bg-card p-3 text-center text-sm">
                <span className="font-medium">{flatLabel(u)}</span>
                {u.area_sqft && <span className="block text-xs text-muted-foreground">{t("cm.flats.sqft", { area: u.area_sqft })}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {billing && units.length > 0 && (
        <section id="balances" className="scroll-mt-20 space-y-3 rounded-xl border bg-card p-5" aria-labelledby="balances-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-prose">
              <h2 id="balances-heading" className="text-base font-semibold">{t("setup.balancesTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("setup.balancesIntro")}</p>
            </div>
            {balances.length > 0 && (
              <a href="/committee/flats/balances" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-2">
                {t("setup.download")}
              </a>
            )}
          </div>
          {balances.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("setup.balancesNone")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-2 pe-3 font-medium">{t("setup.colFlat")}</th>
                    <th scope="col" className="py-2 pe-3 font-medium">{t("setup.colOwner")}</th>
                    <th scope="col" className="py-2 pe-3 text-right font-medium">{t("setup.colBalance")}</th>
                    <th scope="col" className="py-2 pe-3 font-medium">{t("setup.colAsOf")}</th>
                    <th scope="col" className="py-2 font-medium">{t("setup.colStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {balances.map((b) => (
                    <tr key={b.flat} className="border-b last:border-0">
                      <th scope="row" className="py-2 pe-3 text-left font-medium">{b.flat}</th>
                      <td className="py-2 pe-3 text-muted-foreground">{b.owner ?? "—"}</td>
                      <td className="py-2 pe-3 text-right tabular-nums">{amountText(b.amountPaise)}</td>
                      <td className="py-2 pe-3 text-muted-foreground">{fmt.date(b.asOf)}</td>
                      <td className="py-2 text-muted-foreground">
                        {b.signedOffAt ? t("setup.signedOn", { date: fmt.date(b.signedOffAt) }) : t("setup.waiting")}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={5} className="pt-3 text-right font-semibold tabular-nums">
                      {net < 0 ? t("setup.netAdvance", { amount: formatRupees(-net) }) : t("setup.netDue", { amount: formatRupees(net) })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
