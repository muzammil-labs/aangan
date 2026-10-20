import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, AlertTriangle, Bell, Clock, CreditCard, IndianRupee, Megaphone, Pin, Plus, QrCode, Wrench } from "lucide-react";
import { dueStatus, flatLabel, formatRupees } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { EmptyRow, Progress, SectionCard, StatCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { fetchMemberships, getMemberships, getProfile, isCommittee, requireUser } from "@/lib/auth";
import { aiPhotoEnabled } from "@/lib/complaints";
import { balanceText, dateLabel } from "@/lib/money";
import { STATUS_LABELS, STATUS_STYLES } from "@/lib/society";
import { createAdminClient } from "@/lib/supabase/admin";
import { AskAangan } from "./ask-aangan";

export const metadata: Metadata = { title: "Home" };

const IST = "Asia/Kolkata";
const OPEN = ["open", "assigned", "in_progress", "resolved"];

function greeting(now: Date) {
  const h = Number(now.toLocaleString("en-GB", { timeZone: IST, hour: "2-digit", hour12: false }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function ago(iso: string, now: Date) {
  const mins = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d} d ago` : dateLabel(iso);
}

const countOf = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

type Ticket = { id: string; number: number; title: string; status: string; sla_due_at: string | null; created_at: string };
type Notice = { id: string; title: string; body: string; pinned: boolean; created_at: string };
type InboxItem = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export default async function HomePage() {
  const { supabase, user } = await requireUser();
  // Committee roles granted by email before this person signed up are claimed on their first visit; when that
  // happens, read memberships fresh instead of the per-request copy the layout already loaded.
  const { data: claimed } = await supabase.rpc("claim_role_grants");
  const [profile, memberships] = await Promise.all([getProfile(user.id), Number(claimed) > 0 ? fetchMemberships(user.id) : getMemberships(user.id)]);
  const now = new Date();
  const firstName = profile?.full_name.split(" ")[0] ?? "there";
  const active = memberships.filter((m) => m.status === "active" && m.society);
  const pending = memberships.filter((m) => m.status === "pending");
  const society = active[0]?.society ?? null;
  const today = now.toLocaleDateString("en-IN", { timeZone: IST, weekday: "long", day: "numeric", month: "long" });

  if (!society) {
    return (
      <div className="space-y-6">
        <PageHeader title={`${greeting(now)}, ${firstName}`} description={today} />
        {pending.map((m) => (
          <section key={m.id} className="flex items-start gap-3 rounded-xl border border-marigold/40 bg-marigold-soft p-5 text-marigold-strong">
            <Clock className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Waiting for approval{m.society ? ` from ${m.society.name}` : ""}</p>
              <p className="text-sm">Your committee will approve your request to join. You&apos;ll be notified.</p>
            </div>
          </section>
        ))}
        {pending.length === 0 && (
          <EmptyState icon={QrCode} title="Join your society" body="Scan the QR code in your building's lobby, or open the invite link your committee shared." />
        )}
      </div>
    );
  }

  const committee = isCommittee(memberships);
  const flatMembership = active.find((m) => m.society?.id === society.id && m.unit);

  // Flats this person belongs to (ids aren't in the memberships summary).
  const { data: unitRows } = await createAdminClient()
    .from("memberships")
    .select("unit_id")
    .eq("profile_id", user.id)
    .eq("society_id", society.id)
    .eq("status", "active")
    .not("unit_id", "is", null);
  const unitIds = (unitRows ?? []).map((r) => r.unit_id as string);

  const [balances, unpaid, tickets, openMine, notices, inbox, glance] = await Promise.all([
    Promise.all(unitIds.map(async (id) => Number((await supabase.rpc("unit_balance", { p_unit: id })).data ?? 0))),
    unitIds.length
      ? supabase.from("invoices").select("id, due_date, total_paise, paid_paise").in("unit_id", unitIds).in("status", ["issued", "partially_paid"]).order("due_date").limit(1)
      : Promise.resolve({ data: [] as { id: string; due_date: string; total_paise: number; paid_paise: number }[] }),
    supabase.from("tickets").select("id, number, title, status, sla_due_at, created_at").eq("society_id", society.id).eq("raised_by", user.id).neq("status", "closed").order("created_at", { ascending: false }).limit(5),
    countOf(supabase.from("tickets").select("id", { count: "exact", head: true }).eq("society_id", society.id).eq("raised_by", user.id).in("status", OPEN)),
    supabase.from("notices").select("id, title, body, pinned, created_at").eq("society_id", society.id).is("deleted_at", null).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(3),
    supabase.from("inbox_items").select("id, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(5),
    committee
      ? Promise.all([
          supabase.rpc("collection_summary", { p_society: society.id, p_period: now.toISOString().slice(0, 10) }).maybeSingle<{ billed_paise: number; collected_paise: number; outstanding_paise: number; collection_rate: number | null }>(),
          countOf(supabase.from("tickets").select("id", { count: "exact", head: true }).eq("society_id", society.id).in("status", ["open", "assigned", "in_progress"])),
          countOf(supabase.from("tickets").select("id", { count: "exact", head: true }).eq("society_id", society.id).in("status", ["open", "assigned", "in_progress"]).lt("sla_due_at", now.toISOString())),
          countOf(supabase.from("utr_submissions").select("id", { count: "exact", head: true }).eq("society_id", society.id).eq("status", "submitted")),
        ])
      : null,
  ]);

  const balance = balances.reduce((a, b) => a + b, 0);
  const nextInvoice = (unpaid.data ?? [])[0];
  const myTickets = (tickets.data ?? []) as Ticket[];
  const noticeList = (notices.data ?? []) as Notice[];
  const activity = (inbox.data ?? []) as InboxItem[];
  const mostUrgent = myTickets.map((t) => dueStatus(t.sla_due_at, t.status)).find((d) => d.state === "overdue" || d.state === "due_soon");

  return (
    <div className="space-y-8">
      <PageHeader
        title={`${greeting(now)}, ${firstName}`}
        description={`${society.name}${flatMembership?.unit ? ` · Flat ${flatLabel(flatMembership.unit)}` : ""} · ${today}`}
        actions={
          <>
            {balance > 0 && nextInvoice && (
              <Link href={`/dues/${nextInvoice.id}`} className={cn(buttonVariants({ variant: "outline" }), "gap-2 bg-card")}>
                <CreditCard className="size-4" aria-hidden="true" /> Pay {formatRupees(nextInvoice.total_paise - nextInvoice.paid_paise)}
              </Link>
            )}
            {/* Desktop already has this in the top bar. */}
            <Link href="/complaints/new" className={cn(buttonVariants(), "gap-2 sm:hidden")}>
              <Plus className="size-4" aria-hidden="true" /> Report a problem
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
        <StatCard
          icon={IndianRupee}
          label="Your dues"
          value={unitIds.length ? balanceText(balance) : "No flat linked"}
          detail={balance > 0 && nextInvoice ? `Next payment due ${dateLabel(nextInvoice.due_date)}` : "You're all paid up"}
          tone={balance > 0 ? "marigold" : "brand"}
          href="/dues"
        />
        <StatCard
          icon={Wrench}
          label="Your open complaints"
          value={openMine}
          detail={mostUrgent ? mostUrgent.label : openMine ? "All on track" : "Nothing open right now"}
          tone={mostUrgent?.state === "overdue" ? "danger" : "brand"}
          href="/complaints"
        />
        <StatCard
          icon={Megaphone}
          label="Latest notice"
          value={<span className="line-clamp-1 text-lg">{noticeList[0]?.title ?? "No notices yet"}</span>}
          detail={noticeList[0] ? `Posted ${ago(noticeList[0].created_at, now)}` : "Your committee's notices appear here"}
          tone="neutral"
          href="/notices"
        />
      </div>

      {aiPhotoEnabled() && <AskAangan />}

      {glance && (() => {
        const [{ data: sum }, openAll, overdueAll, waiting] = glance;
        const rate = Math.round(Number(sum?.collection_rate ?? 0));
        return (
          <section className="rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
              <h2 className="text-sm font-semibold">{society.name} this month</h2>
              <Link href="/committee" className="text-sm font-medium text-brand hover:underline">Committee overview →</Link>
            </div>
            <dl className="grid divide-y sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
              <div className="px-5 py-4">
                <dt className="text-xs font-medium text-muted-foreground">Collected</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{formatRupees(Number(sum?.collected_paise ?? 0))}</dd>
                <dd className="mt-2"><Progress value={rate} label={`${rate}% of this month's dues collected`} /></dd>
                <dd className="mt-1 text-xs text-muted-foreground">{rate}% of {formatRupees(Number(sum?.billed_paise ?? 0))}</dd>
              </div>
              <div className="px-5 py-4">
                <dt className="text-xs font-medium text-muted-foreground">Outstanding</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{formatRupees(Number(sum?.outstanding_paise ?? 0))}</dd>
                <dd className="mt-1 text-xs text-muted-foreground"><Link href="/committee/dues" className="hover:underline">See who hasn&apos;t paid</Link></dd>
              </div>
              <div className="px-5 py-4">
                <dt className="text-xs font-medium text-muted-foreground">Open complaints</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{openAll}</dd>
                <dd className={cn("mt-1 text-xs", overdueAll ? "font-medium text-destructive" : "text-muted-foreground")}>
                  {overdueAll ? `${overdueAll} overdue` : "None overdue"}
                </dd>
              </div>
              <div className="px-5 py-4">
                <dt className="text-xs font-medium text-muted-foreground">Payments to confirm</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{waiting}</dd>
                <dd className="mt-1 text-xs text-muted-foreground"><Link href="/committee/payments" className="hover:underline">Open the queue</Link></dd>
              </div>
            </dl>
          </section>
        );
      })()}

      <div className="grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <SectionCard title="Your complaints" href="/complaints" className="lg:col-span-2">
          {myTickets.length === 0 ? (
            <EmptyRow>Nothing open. If something&apos;s broken, report it with a photo.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {myTickets.map((t) => {
                const due = dueStatus(t.sla_due_at, t.status);
                return (
                  <li key={t.id}>
                    <Link href={`/complaints/${t.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/60">
                      <span className="w-10 shrink-0 text-xs font-medium text-muted-foreground tabular-nums">#{t.number}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{t.title}</p>
                        <p className={cn("text-xs", due.state === "overdue" ? "font-medium text-destructive" : due.state === "due_soon" ? "font-medium text-warning" : "text-muted-foreground")}>
                          {due.state === "done" ? `Raised ${ago(t.created_at, now)}` : due.label}
                        </p>
                      </div>
                      <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLES[t.status])}>{STATUS_LABELS[t.status]}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Notices" href="/notices">
          {noticeList.length === 0 ? (
            <EmptyRow>No notices yet.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {noticeList.map((n) => (
                <li key={n.id} className="px-5 py-3.5">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    {n.pinned && (
                      <>
                        <Pin className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
                        <span className="sr-only">Pinned: </span>
                      </>
                    )}
                    <span className="line-clamp-1">{n.title}</span>
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{ago(n.created_at, now)}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Recent activity" href="/inbox" linkLabel="Open inbox">
        {activity.length === 0 ? (
          <EmptyRow>Updates on your complaints and payments will show up here.</EmptyRow>
        ) : (
          <ul className="divide-y">
            {activity.map((a) => {
              const body = (
                <>
                  <span className={cn("mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full", a.read_at ? "bg-muted text-muted-foreground" : "bg-brand-soft text-brand")}>
                    {/overdue|reject/i.test(a.title) ? <AlertTriangle className="size-4" aria-hidden="true" /> : <Bell className="size-4" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-sm", a.read_at ? "text-muted-foreground" : "font-medium")}>
                      {!a.read_at && <span className="sr-only">Unread: </span>}
                      {a.title}
                    </p>
                    {a.body && <p className="truncate text-xs text-muted-foreground">{a.body}</p>}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{ago(a.created_at, now)}</span>
                </>
              );
              return (
                <li key={a.id}>
                  {a.link ? (
                    <Link href={a.link} className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-muted/60">{body}</Link>
                  ) : (
                    <div className="flex items-start gap-3 px-5 py-3.5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <Link
        href="/transparency"
        className="flex items-center justify-between gap-4 rounded-xl border bg-brand-soft p-5 text-brand-strong transition-colors hover:border-brand/40"
      >
        <span>
          <span className="block text-sm font-semibold">See where the society&apos;s money goes</span>
          <span className="block text-sm opacity-80">Collections, spending by category and complaint performance, open to every resident.</span>
        </span>
        <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
      </Link>
    </div>
  );
}
