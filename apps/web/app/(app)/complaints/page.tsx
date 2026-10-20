import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Wrench } from "lucide-react";
import { buttonVariants, cn } from "@aangan/ui";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { STATUS_LABELS, STATUS_STYLES, requireSociety } from "@/lib/society";
import { dueStatus, flatLabel, type DueState } from "@aangan/core";

export const metadata: Metadata = { title: "Complaints" };

const DUE_STYLES: Record<DueState, string> = {
  overdue: "text-destructive font-medium",
  due_soon: "text-warning font-medium",
  on_track: "text-muted-foreground",
  done: "text-muted-foreground",
};

type Row = { id: string; number: number; title: string; status: string; area: string; created_at: string; sla_due_at: string | null; raised_by: string; unit: { number: string; block: { name: string } | null } | null };

export default async function ComplaintsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { supabase, user, society, can } = await requireSociety();
  if (!society) {
    return <EmptyState icon={Wrench} title="Join your society first" body="Once your committee approves you, you can report problems here." />;
  }
  const { view } = await searchParams;
  const manager = can("tickets.manage");
  const showAll = manager && view !== "mine";

  let query = supabase
    .from("tickets")
    .select("id, number, title, status, area, created_at, sla_due_at, raised_by, unit:units(number, block:blocks(name))")
    .eq("society_id", society.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (!showAll) query = query.eq("raised_by", user.id);
  const { data } = await query;
  const tickets = (data ?? []) as unknown as Row[];
  // Open work most-urgent first (overdue at the top); closed ones newest first.
  const open = tickets.filter((t) => t.status !== "closed").sort((a, b) => (a.sla_due_at ?? "").localeCompare(b.sla_due_at ?? ""));
  const done = tickets.filter((t) => t.status === "closed");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaints"
        description="Every problem gets a number, a target fix time and a clear status."
        actions={
          <Link href="/complaints/new" className={cn(buttonVariants(), "gap-2")}>
            <Plus className="size-4" aria-hidden="true" /> Report a problem
          </Link>
        }
      />
      {manager && (
        <div className="flex gap-2 text-sm">
          <Link href="/complaints" aria-current={showAll ? "page" : undefined} className={cn("rounded-full px-4 py-2", showAll ? "bg-primary text-primary-foreground" : "bg-card")}>All in society</Link>
          <Link href="/complaints?view=mine" aria-current={!showAll ? "page" : undefined} className={cn("rounded-full px-4 py-2", !showAll ? "bg-primary text-primary-foreground" : "bg-card")}>Mine</Link>
        </div>
      )}
      {tickets.length === 0 ? (
        <EmptyState icon={Wrench} title="No complaints yet" body="Something broken? Report it with a photo and follow it until it's fixed." />
      ) : (
        <>
          <TicketList title="Open" tickets={open} />
          {done.length > 0 && <TicketList title="Closed" tickets={done} />}
        </>
      )}
    </div>
  );
}

function TicketList({ title, tickets }: { title: string; tickets: Row[] }) {
  if (tickets.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">{title} ({tickets.length})</h2>
      <ul className="divide-y rounded-xl border bg-card">
        {tickets.map((t) => {
          const due = dueStatus(t.sla_due_at, t.status);
          return (
          <li key={t.id}>
            <Link href={`/complaints/${t.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-accent transition-colors">
              <div className="min-w-0">
                <p className="truncate font-medium">#{t.number} {t.title}</p>
                <p className="text-xs text-muted-foreground">
                  {t.area === "common" ? "Common area" : t.unit ? `Flat ${flatLabel(t.unit)}` : ""} ·{" "}
                  {new Date(t.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  {due.label && t.status !== "closed" && (
                    <>
                      {" · "}
                      <span className={DUE_STYLES[due.state]}>{due.label}</span>
                    </>
                  )}
                </p>
              </div>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLES[t.status])}>{STATUS_LABELS[t.status]}</span>
            </Link>
          </li>
          );
        })}
      </ul>
    </section>
  );
}
