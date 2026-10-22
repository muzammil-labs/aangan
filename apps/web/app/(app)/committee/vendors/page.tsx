import type { Metadata } from "next";
import { Phone } from "lucide-react";
import { amcState, byRenewal, formatRupees, istToday, telHref } from "@aangan/core";
import { Alert, cn } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { requireCommittee } from "@/lib/committee";
import { intlTag } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { AMC_STYLES, amcText, vendorCategoryLabel } from "@/lib/vendors";
import { toggleVendor } from "./actions";
import { VendorForm, type VendorDefaults } from "./vendor-form";

export const metadata: Metadata = { title: "Vendors" };

type Vendor = VendorDefaults & { active: boolean };

export default async function VendorsPage() {
  const { supabase, society, can } = await requireCommittee();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const manage = can("billing.manage") || can("society.manage");

  const [{ data: vendorRows }, { data: docRows }] = await Promise.all([
    supabase
      .from("vendors")
      .select("id, name, category, phone, gstin, amc_start, amc_end, contract_paise, document_id, notes, active")
      .eq("society_id", society.id),
    supabase.from("documents").select("id, title").eq("society_id", society.id).is("deleted_at", null).order("created_at", { ascending: false }),
  ]);
  const today = istToday();
  const all = (vendorRows ?? []) as Vendor[];
  const active = byRenewal(all.filter((v) => v.active), today);
  const inactive = byRenewal(all.filter((v) => !v.active), today);
  const documents = (docRows ?? []) as { id: string; title: string }[];
  const docTitle = new Map(documents.map((d) => [d.id, d.title]));
  const attention = active.filter((v) => ["expired", "renew_soon"].includes(amcState(v.amc_end, today).state)).length;
  const dateText = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(intlTag(locale), { dateStyle: "medium" });

  const row = (v: Vendor) => {
    const s = amcState(v.amc_end, today);
    return (
      <li key={v.id} className="space-y-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={cn("font-medium", !v.active && "text-muted-foreground line-through")}>{v.name}</p>
            <p className="text-sm text-muted-foreground">
              {vendorCategoryLabel(t, v.category)}
              {v.contract_paise != null ? ` · ${t("vendors.value", { amount: formatRupees(v.contract_paise) })}` : ""}
              {v.gstin ? ` · GSTIN ${v.gstin}` : ""}
              {v.document_id && docTitle.has(v.document_id) ? ` · ${docTitle.get(v.document_id)}` : ""}
            </p>
            {v.notes && <p className="mt-1 text-sm">{v.notes}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {v.active ? (
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", AMC_STYLES[s.state])}>
                {amcText(t, s, v.amc_end ? dateText(v.amc_end) : "")}
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{t("vendors.inactive")}</span>
            )}
            {v.phone && (
              <a
                href={telHref(v.phone)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-brand-strong hover:bg-brand-soft"
              >
                <Phone className="size-4" aria-hidden="true" /> {v.phone}
              </a>
            )}
          </div>
        </div>
        {manage && (
          <div className="flex flex-wrap items-start gap-2">
            <details className="min-w-0 flex-1">
              <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-sm font-medium text-brand-strong hover:bg-brand-soft">
                {t("vendors.editTitle", { name: v.name })}
              </summary>
              <div className="mt-3 rounded-lg border bg-background p-4">
                <VendorForm vendor={v} documents={documents} />
              </div>
            </details>
            <form action={toggleVendor}>
              <input type="hidden" name="id" value={v.id} />
              <input type="hidden" name="active" value={v.active ? "0" : "1"} />
              <SubmitButton variant="outline" size="sm">{v.active ? t("vendors.deactivate") : t("vendors.reactivate")}</SubmitButton>
            </form>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("vendors.title")} description={t("vendors.description")} />
      <CommitteeTabs />
      {attention > 0 && <Alert variant="info">{t("vendors.attention", { count: attention })}</Alert>}
      {manage ? (
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">{t("vendors.addTitle")}</h2>
          <VendorForm documents={documents} />
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">{t("vendors.readOnly")}</p>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {all.length === 0 && <li className="p-4 text-sm text-muted-foreground">{t("vendors.empty")}</li>}
        {active.map(row)}
        {inactive.map(row)}
      </ul>
    </div>
  );
}
