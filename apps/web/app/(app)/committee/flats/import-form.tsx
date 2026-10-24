"use client";

import { useActionState } from "react";
import { Alert, Button } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { importFlats, type ImportState } from "../actions";

const SUMMARY_KEYS = {
  units_created: "cm.flats.units_created",
  units_updated: "cm.flats.units_updated",
  blocks_created: "cm.flats.blocks_created",
  contacts: "cm.flats.contacts",
  balances: "cm.flats.balances",
  balances_locked: "cm.flats.balances_locked",
} as const;

export function ImportForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<ImportState, FormData>(importFlats, { status: "idle" });
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="file" className="sr-only">{t("cm.flats.fileLabel")}</label>
        <input id="file" name="file" type="file" accept=".csv,text/csv" required className="text-sm file:me-3 file:h-10 file:rounded-lg file:border file:bg-card file:px-3 file:text-sm" />
        <Button type="submit" disabled={pending}>{pending ? t("cm.flats.importing") : t("cm.flats.import")}</Button>
      </form>

      <div aria-live="polite">
        {state.status === "error" && <Alert variant="error">{state.message}</Alert>}
        {state.status === "invalid" && (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium text-destructive">{t("cm.flats.nothingImported")}</p>
            <ul className="mt-2 space-y-1">
              {state.errors?.map((e) => (
                <li key={e.line}><span className="font-mono">{t("cm.flats.line", { line: e.line })}</span> {e.message}</li>
              ))}
            </ul>
          </div>
        )}
        {state.status === "done" && state.summary && (
          <div className="rounded-lg border border-success/40 bg-success/5 p-4 text-sm">
            <p className="font-medium">{t("cm.flats.done")}</p>
            <ul className="mt-2 space-y-1">
              {Object.entries(state.summary).filter(([, n]) => n > 0).map(([k, n]) => (
                <li key={k}>{n} {k in SUMMARY_KEYS ? t(SUMMARY_KEYS[k as keyof typeof SUMMARY_KEYS]) : k}</li>
              ))}
            </ul>
          </div>
        )}
        {state.warnings && state.warnings.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm text-warning">
            {state.warnings.slice(0, 10).map((w) => (
              <li key={w.line}>{t("cm.flats.line", { line: w.line })} {w.message}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
