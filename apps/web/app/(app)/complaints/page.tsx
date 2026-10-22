import type { Metadata } from "next";
import Link from "next/link";
import { Download, Plus, Search, Wrench } from "lucide-react";
import { buttonVariants, cn, Input } from "@aangan/ui";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { dateFormats } from "@/lib/dues";
import { dueText, loadComplaints, placeLabel, type ComplaintRow } from "@/lib/complaints";
import { getLocale, getT } from "@/lib/i18n-server";
import type { Locale, Translate } from "@/lib/i18n";
import { STATUS_STYLES, requireSociety, statusLabel } from "@/lib/society";
import { COMPLAINT_FILTERS, dueStatus, filterComplaints, parseFilter, type DueState } from "@aangan/core";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("complaints.meta.list") };
}

const DUE_STYLES: Record<DueState, string> = {
  overdue: "text-destructive font-medium",
  due_soon: "text-warning font-medium",
  on_track: "text-muted-foreground",
  done: "text-muted-foreground",
};


type Params = { view?: string; q?: string; status?: string };

/** The page's own address with some parameters changed (keeps the others). */
function href(base: Params, change: Partial<Params>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...change })) if (v && !(k === "status" && v === "all")) p.set(k, v);
  const s = p.toString();
  return s ? `/complaints?${s}` : "/complaints";
}

export default async function ComplaintsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { supabase, user, society, can } = await requireSociety();
  const t = await getT();
  const locale = await getLocale();
  if (!society) {
    return <EmptyState icon={Wrench} title={t("complaints.list.joinTitle")} body={t("complaints.list.joinBody")} />;
  }
  const params = await searchParams;
  const manager = can("tickets.manage");
  const showAll = manager && params.view !== "mine";
  const q = (params.q ?? "").slice(0, 80);
  const filter = parseFilter(params.status);
  const base: Params = { view: params.view === "mine" ? "mine" : undefined, q: q || undefined, status: filter };

  const tickets = await loadComplaints(supabase, { userId: user.id, societyId: society.id, all: showAll });
  const { rows, counts } = filterComplaints(tickets, { q, filter, now: new Date() });
  // Open work most-urgent first (overdue at the top); closed ones newest first.
  const open = rows.filter((t) => t.status !== "closed").sort((a, b) => (a.sla_due_at ?? "").localeCompare(b.sla_due_at ?? ""));
  const done = rows.filter((t) => t.status === "closed");
  const exportHref = href(base, {}).replace("/complaints", "/complaints/export");

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("complaints.list.title")}
        description={t("complaints.list.description")}
        actions={
          <Link href="/complaints/new" className={cn(buttonVariants(), "gap-2")}>
            <Plus className="size-4" aria-hidden="true" /> {t("complaints.list.report")}
          </Link>
        }
      />
      {manager && (
        <div className="flex gap-2 text-sm">
          <Link href={href(base, { view: undefined })} aria-current={showAll ? "page" : undefined} className={cn("rounded-full px-4 py-2", showAll ? "bg-primary text-primary-foreground" : "bg-card")}>{t("complaints.list.viewAll")}</Link>
          <Link href={href(base, { view: "mine" })} aria-current={!showAll ? "page" : undefined} className={cn("rounded-full px-4 py-2", !showAll ? "bg-primary text-primary-foreground" : "bg-card")}>{t("complaints.list.viewMine")}</Link>
        </div>
      )}

      {tickets.length === 0 ? (
        <EmptyState icon={Wrench} title={t("complaints.list.emptyTitle")} body={t("complaints.list.emptyBody")} />
      ) : (
        <>
          <div className="space-y-3">
            <form role="search" action="/complaints" className="flex gap-2">
              {base.view && <input type="hidden" name="view" value={base.view} />}
              {filter !== "all" && <input type="hidden" name="status" value={filter} />}
              <label htmlFor="complaint-search" className="sr-only">{t("complaints.list.searchLabel")}</label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="complaint-search" name="q" type="search" defaultValue={q} maxLength={80} placeholder={t("complaints.list.searchPlaceholder")} className="ps-9" />
              </div>
              <button type="submit" className={buttonVariants({ variant: "outline" })}>{t("complaints.list.search")}</button>
            </form>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("complaints.list.filterLabel")}>
              {COMPLAINT_FILTERS.map((f) => (
                <Link
                  key={f}
                  href={href(base, { status: f })}
                  aria-current={filter === f ? "true" : undefined}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                    filter === f ? "border-brand bg-brand-soft text-brand-strong" : "bg-card text-muted-foreground hover:text-foreground",
                    f === "overdue" && counts.overdue > 0 && filter !== f && "text-destructive",
                  )}
                >
                  {t(`complaints.filter.${f}`)} <span className="tabular-nums opacity-80">{counts[f]}</span>
                </Link>
              ))}
              <a href={exportHref} className="ms-auto inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline">
                <Download className="size-3.5" aria-hidden="true" /> {t("complaints.list.download")}
              </a>
            </div>
          </div>

          {rows.length === 0 ? (
            <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
              {t("complaints.list.noMatch")} <Link href={href(base, { q: undefined, status: "all" })} className="font-medium text-primary underline">{t("complaints.list.clear")}</Link>
            </p>
          ) : (
            <>
              <TicketList t={t} locale={locale} title={t("complaints.list.open")} tickets={open} />
              {done.length > 0 && <TicketList t={t} locale={locale} title={t("complaints.list.closed")} tickets={done} />}
            </>
          )}
        </>
      )}
    </div>
  );
}

function TicketList({ t: tr, locale, title, tickets }: { t: Translate; locale: Locale; title: string; tickets: ComplaintRow[] }) {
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
                    {placeLabel(tr, t)} · {dateFormats(locale).short(t.created_at)}
                    {due.label && t.status !== "closed" && (
                      <>
                        {" · "}
                        <span className={DUE_STYLES[due.state]}>{dueText(tr, locale, due)}</span>
                      </>
                    )}
                  </p>
                </div>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLES[t.status])}>{statusLabel(tr, t.status)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
