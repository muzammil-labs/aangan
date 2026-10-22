"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect, Textarea } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { VENDOR_CATEGORIES, vendorCategoryLabel } from "@/lib/vendors";
import { saveVendor, type VendorState } from "./actions";

export type VendorDefaults = {
  id: string;
  name: string;
  category: string;
  phone: string | null;
  gstin: string | null;
  amc_start: string | null;
  amc_end: string | null;
  contract_paise: number | null;
  document_id: string | null;
  notes: string | null;
};

/** Adds a vendor (no `vendor`) or edits one. Every field but name and service is optional. */
export function VendorForm({ vendor, documents }: { vendor?: VendorDefaults; documents: { id: string; title: string }[] }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<VendorState, FormData>(saveVendor, {});
  const formRef = useRef<HTMLFormElement>(null);
  const p = vendor ? `v-${vendor.id}-` : "v-new-";

  useEffect(() => {
    if (state.ok && !vendor) formRef.current?.reset();
  }, [state, vendor]);

  return (
    <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
      {vendor && <input type="hidden" name="id" value={vendor.id} />}
      <div className="space-y-1.5">
        <Label htmlFor={`${p}name`}>{t("vendors.name")}</Label>
        <Input id={`${p}name`} name="name" required minLength={2} maxLength={120} defaultValue={vendor?.name} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${p}category`}>{t("vendors.category")}</Label>
        <NativeSelect id={`${p}category`} name="category" defaultValue={vendor?.category ?? "lift"}>
          {VENDOR_CATEGORIES.map((c) => (
            <option key={c} value={c}>{vendorCategoryLabel(t, c)}</option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${p}phone`}>{t("vendors.phone")}</Label>
        <Input id={`${p}phone`} name="phone" type="tel" inputMode="tel" maxLength={20} defaultValue={vendor?.phone ?? ""} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${p}gstin`}>{t("vendors.gstin")}</Label>
        <Input
          id={`${p}gstin`}
          name="gstin"
          maxLength={20}
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby={`${p}gstin-hint`}
          defaultValue={vendor?.gstin ?? ""}
        />
        <p id={`${p}gstin-hint`} className="text-xs text-muted-foreground">{t("vendors.gstinHint")}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${p}start`}>{t("vendors.start")}</Label>
        <Input id={`${p}start`} name="amc_start" type="date" defaultValue={vendor?.amc_start ?? ""} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${p}end`}>{t("vendors.end")}</Label>
        <Input id={`${p}end`} name="amc_end" type="date" defaultValue={vendor?.amc_end ?? ""} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${p}amount`}>{t("vendors.amount")}</Label>
        <Input
          id={`${p}amount`}
          name="amount"
          inputMode="decimal"
          maxLength={16}
          defaultValue={vendor?.contract_paise != null ? String(vendor.contract_paise / 100) : ""}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${p}document`}>{t("vendors.document")}</Label>
        <NativeSelect id={`${p}document`} name="document_id" defaultValue={vendor?.document_id ?? ""}>
          <option value="">{t("vendors.noDocument")}</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>{d.title}</option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={`${p}notes`}>{t("vendors.notes")}</Label>
        <Textarea id={`${p}notes`} name="notes" rows={2} maxLength={300} defaultValue={vendor?.notes ?? ""} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>{vendor ? t("vendors.save") : t("vendors.add")}</Button>
        <p aria-live="polite" className="text-sm">
          {state.ok && <span className="text-brand-strong">{state.ok}</span>}
        </p>
      </div>
      {state.message && (
        <Alert variant="error" className="sm:col-span-2">{state.message}</Alert>
      )}
    </form>
  );
}
