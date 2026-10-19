"use client";

import { useActionState } from "react";
import { Button } from "@aangan/ui";
import { importFlats, type ImportState } from "../actions";

const LABELS: Record<string, string> = {
  units_created: "flats added",
  units_updated: "flats updated",
  blocks_created: "blocks added",
  contacts: "contacts saved",
  balances: "opening balances saved",
  balances_locked: "balances skipped (already signed off)",
};

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importFlats, { status: "idle" });
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="file" className="sr-only">Flat list CSV</label>
        <input id="file" name="file" type="file" accept=".csv,text/csv" required className="text-sm file:me-3 file:h-10 file:rounded-lg file:border file:bg-card file:px-3 file:text-sm" />
        <Button type="submit" disabled={pending} className="h-10 text-sm">{pending ? "Importing…" : "Import flats"}</Button>
      </form>

      <div aria-live="polite">
        {state.status === "error" && <p role="alert" className="text-sm text-destructive">{state.message}</p>}
        {state.status === "invalid" && (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium text-destructive">Nothing was imported. Fix these lines and upload again:</p>
            <ul className="mt-2 space-y-1">
              {state.errors?.map((e) => (
                <li key={e.line}><span className="font-mono">Line {e.line}:</span> {e.message}</li>
              ))}
            </ul>
          </div>
        )}
        {state.status === "done" && state.summary && (
          <div className="rounded-lg border border-success/40 bg-success/5 p-4 text-sm">
            <p className="font-medium">Import complete</p>
            <ul className="mt-2 space-y-1">
              {Object.entries(state.summary).filter(([, n]) => n > 0).map(([k, n]) => (
                <li key={k}>{n} {LABELS[k] ?? k}</li>
              ))}
            </ul>
          </div>
        )}
        {state.warnings && state.warnings.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm text-warning">
            {state.warnings.slice(0, 10).map((w) => (
              <li key={w.line}>Line {w.line}: {w.message}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
