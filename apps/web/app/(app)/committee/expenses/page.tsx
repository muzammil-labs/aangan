import type { Metadata } from "next";
import { CheckCircle2, XCircle } from "lucide-react";
import { formatRupees } from "@aangan/core";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { EmptyRow, SectionCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { requireCommittee } from "@/lib/committee";
import { aiPhotoEnabled } from "@/lib/complaints";
import { expenseLabel } from "@/lib/expenses";
import { dateLabel } from "@/lib/money";
import { decideExpense } from "./actions";
import { ExpenseForm } from "./expense-form";

export const metadata: Metadata = { title: "Expenses" };

type Row = {
  id: string;
  spent_on: string;
  category: string;
  description: string;
  vendor: string | null;
  amount_paise: number;
  status: "pending" | "approved" | "rejected";
  recorded_by: string;
  decision_note: string | null;
  recorder: { full_name: string } | null;
  decider: { full_name: string } | null;
};

export default async function ExpensesPage() {
  const { supabase, user, society, can } = await requireCommittee();
  const canDecide = can("billing.manage") || can("payments.approve");
  const { data } = await supabase
    .from("expenses")
    .select(
      "id, spent_on, category, description, vendor, amount_paise, status, recorded_by, decision_note, recorder:profiles!expenses_recorded_by_fkey(full_name), decider:profiles!expenses_decided_by_fkey(full_name)",
    )
    .eq("society_id", society.id)
    .order("spent_on", { ascending: false })
    .order("recorded_at", { ascending: false })
    .limit(60);
  const rows = (data ?? []) as unknown as Row[];
  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending").slice(0, 20);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  return (
    <div className="space-y-8">
      <PageHeader title="Expenses" description={`${society.name} · every spend needs a second committee member's approval`} />
      <CommitteeTabs />
      {can("billing.manage") && <ExpenseForm today={today} aiEnabled={aiPhotoEnabled()} />}

      <SectionCard title={`Waiting for approval (${pending.length})`}>
        {pending.length === 0 ? (
          <EmptyRow>Nothing waiting. Expenses you record appear here until someone else approves them.</EmptyRow>
        ) : (
          <ul className="divide-y">
            {pending.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{e.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {expenseLabel(e.category)} · {dateLabel(e.spent_on)}
                    {e.vendor ? ` · ${e.vendor}` : ""} · recorded by {e.recorder?.full_name ?? "a committee member"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold tabular-nums">{formatRupees(e.amount_paise)}</span>
                  {canDecide && e.recorded_by !== user.id ? (
                    <form action={decideExpense} className="flex gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <SubmitButton name="decision" value="reject" variant="outline" size="sm">Reject</SubmitButton>
                      <SubmitButton name="decision" value="approve" size="sm">Approve</SubmitButton>
                    </form>
                  ) : (
                    <span className="text-xs text-muted-foreground">{e.recorded_by === user.id ? "Needs another approver" : "View only"}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Recent decisions">
        {decided.length === 0 ? (
          <EmptyRow>Approved and rejected expenses will be listed here.</EmptyRow>
        ) : (
          <ul className="divide-y">
            {decided.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  {e.status === "approved" ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" aria-label="Approved" />
                  ) : (
                    <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Rejected" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{e.description}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {expenseLabel(e.category)} · {dateLabel(e.spent_on)} · {e.status === "approved" ? "approved" : "rejected"} by {e.decider?.full_name ?? "a committee member"}
                    </p>
                  </div>
                </div>
                <span className={`shrink-0 text-sm font-semibold tabular-nums ${e.status === "rejected" ? "text-muted-foreground line-through" : ""}`}>
                  {formatRupees(e.amount_paise)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
