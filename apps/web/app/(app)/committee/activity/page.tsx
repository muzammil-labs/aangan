import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { describeAudit } from "@aangan/core";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { SectionCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";

export const metadata: Metadata = { title: "Activity" };

type Row = { id: string; actor_id: string | null; action: string; entity: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; at: string };

// Entities worth showing; bulk bookkeeping rows (opening balances, invoice lines) stay in the database only.
const SHOWN = ["memberships", "membership_roles", "societies", "billing_rules", "payments", "expenses", "offline_payments", "documents"];

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

const PAGE = 100;
const MOST = 2000;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { supabase, society, can } = await requireCommittee();
  // 100 entries to start; "Show more" adds 100 each time (one extra row is read to know whether more exist).
  const asked = Number.parseInt((await searchParams).n ?? "", 10);
  const shown = Number.isFinite(asked) ? Math.min(Math.max(asked, PAGE), MOST) : PAGE;
  if (!can("audit.view")) {
    return <EmptyState icon={History} title="Not available for your role" body="The activity log is visible to the president, secretary, treasurer, committee members and auditors." />;
  }

  const { data } = await supabase
    .from("audit_log")
    .select("id, actor_id, action, entity, before, after, at")
    .eq("society_id", society.id)
    .in("entity", SHOWN)
    .order("at", { ascending: false })
    .limit(shown + 1);
  const hasMore = (data ?? []).length > shown;
  const rows = ((data ?? []) as Row[]).slice(0, shown);

  const actorIds = [...new Set(rows.flatMap((r) => (r.actor_id ? [r.actor_id] : [])))];
  const { data: people } = actorIds.length ? await supabase.from("profiles").select("id, full_name").in("id", actorIds) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id as string, p.full_name as string]));

  const groups = new Map<string, Row[]>();
  for (const r of rows) groups.set(day(r.at), [...(groups.get(day(r.at)) ?? []), r]);

  return (
    <div className="space-y-8">
      <PageHeader title="Activity" description={`${society.name} · who changed what, kept as a permanent record`} />
      <CommitteeTabs />

      {rows.length === 0 ? (
        <EmptyState icon={History} title="No activity yet" body="Approvals, payments, expenses, role changes and documents are recorded here automatically." />
      ) : (
        [...groups.entries()].map(([label, list]) => (
          <SectionCard key={label} title={label}>
            <ul className="divide-y">
              {list.map((r) => {
                const d = describeAudit(r);
                return (
                  <li key={r.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{d.text}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.actor_id ? (names.get(r.actor_id) ?? "A committee member") : "Aangan"}
                        {d.detail ? ` · ${d.detail}` : ""}
                      </p>
                    </div>
                    <time dateTime={r.at} className="shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">{time(r.at)}</time>
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        ))
      )}
      {hasMore && (
        <Link href={`?n=${Math.min(shown + PAGE, MOST)}`} scroll={false} className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline">
          Show older activity
        </Link>
      )}
    </div>
  );
}
