"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, CircleAlert, CircleHelp } from "lucide-react";
import { formatRupees } from "@aangan/core";
import { Alert, Button } from "@aangan/ui";
import { SubmitButton } from "@/components/app/submit-button";
import { confirmMatched, matchStatement, type StatementRow, type StatementState } from "./actions";

const STATUS = {
  match: { icon: CheckCircle2, label: "Found in the statement", tone: "text-brand" },
  amount_differs: { icon: CircleAlert, label: "Amount is different", tone: "text-marigold-strong" },
  not_found: { icon: CircleHelp, label: "Not in the statement", tone: "text-muted-foreground" },
} as const;

function Results({ rows }: { rows: StatementRow[] }) {
  const matched = rows.filter((r) => r.status === "match");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(matched.map((r) => r.id)));
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <form action={confirmMatched} className="space-y-4">
      <p className="text-sm">
        <strong>{matched.length}</strong> of {rows.length} waiting payments are in your statement with the right amount. Payments that differ or aren&apos;t found stay in the queue below for you to check by hand.
      </p>
      <ul className="divide-y rounded-lg border">
        {rows.map((r) => {
          const S = STATUS[r.status];
          return (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              {r.status === "match" ? (
                <input
                  type="checkbox"
                  name="id"
                  value={r.id}
                  checked={picked.has(r.id)}
                  onChange={() => toggle(r.id)}
                  aria-label={`Confirm flat ${r.flat}`}
                  className="size-5 shrink-0 accent-[var(--color-primary)]"
                />
              ) : (
                <span className="size-5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  Flat {r.flat} · <span className="tabular-nums">{formatRupees(r.amountPaise)}</span> <span className="text-muted-foreground">· {r.person}</span>
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  UTR <span className="font-mono">{r.utr}</span>
                  {r.status === "amount_differs" && r.statementAmountPaise !== undefined ? ` · bank shows ${formatRupees(r.statementAmountPaise)}` : ""}
                </p>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${S.tone}`}>
                <S.icon className="size-4" aria-hidden="true" /> <span className="max-sm:sr-only">{S.label}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <SubmitButton disabled={picked.size === 0} pendingLabel="Confirming…">
        Confirm {picked.size} payment{picked.size === 1 ? "" : "s"}
      </SubmitButton>
    </form>
  );
}

export function StatementForm() {
  const [state, action, pending] = useActionState<StatementState, FormData>(matchStatement, {});
  return (
    <div className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">Match against your bank statement</h2>
        <p className="text-sm text-muted-foreground">
          Download the society account&apos;s statement as CSV from your bank and upload it. Aangan finds each resident&apos;s UTR in it, and you confirm all the matches in one go. The file is read once and not stored.
        </p>
      </div>
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <label htmlFor="statement" className="text-sm font-medium">Bank statement (CSV)</label>
          <input
            id="statement"
            name="statement"
            type="file"
            accept=".csv,text/csv"
            required
            className="block w-full text-sm file:me-3 file:min-h-10 file:rounded-lg file:border file:bg-card file:px-3 file:text-sm file:font-medium"
          />
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Reading…" : "Find matches"}</Button>
      </form>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.rows && <Results key={state.rows.map((r) => r.id).join()} rows={state.rows} />}
    </div>
  );
}
