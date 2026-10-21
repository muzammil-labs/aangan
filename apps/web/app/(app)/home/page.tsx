import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Megaphone, Pin, Plus, QrCode, Vote } from "lucide-react";
import { dueStatus, flatLabel, formatRupees, statementView, type DuesStatement } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { EmptyRow, Progress, SectionCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { TrackerDots } from "@/components/app/progress-tracker";
import { fetchMemberships, getMemberships, getProfile, isCommittee, requireUser } from "@/lib/auth";
import { aiPhotoEnabled } from "@/lib/complaints";
import { billName, dateFormats, getMyDues, lateText, statementFlat } from "@/lib/dues";
import { type Locale, type Translate } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { getResidentToday, percent, type ResidentToday } from "@/lib/today";
import { TRACKER_STEPS, trackerState } from "@/lib/tracker";
import { STATUS_LABELS, STATUS_STYLES } from "@/lib/society";
import { AskAangan } from "./ask-aangan";

export const metadata: Metadata = { title: "Home" };

const IST = "Asia/Kolkata";

function greetingKey(now: Date) {
  const h = Number(now.toLocaleString("en-GB", { timeZone: IST, hour: "2-digit", hour12: false }));
  return h < 12 ? "today.morning" : h < 17 ? "today.afternoon" : "today.evening";
}

/**
 * Resident Today (board review §6.2): what needs the person first, then their complaints as progress, then the society
 * this month. Two parallel calls build it: the dues statement (same lines and "To pay" as the Dues screen) and
 * resident_today (migration 0023).
 */
export default async function HomePage() {
  const { supabase, user } = await requireUser();
  // Committee roles granted by email before this person signed up are claimed on their first visit; when that
  // happens, read memberships fresh instead of the per-request copy the layout already loaded.
  const { data: claimed } = await supabase.rpc("claim_role_grants");
  const [profile, memberships, t, locale] = await Promise.all([
    getProfile(user.id),
    Number(claimed) > 0 ? fetchMemberships(user.id) : getMemberships(user.id),
    getT(),
    getLocale(),
  ]);
  const now = new Date();
  const firstName = profile?.full_name.split(" ")[0] ?? "there";
  const active = memberships.filter((m) => m.status === "active" && m.society);
  const pending = memberships.filter((m) => m.status === "pending");
  const society = active[0]?.society ?? null;
  const fmt = dateFormats(locale);
  const todayText = now.toLocaleDateString("en-IN", { timeZone: IST, weekday: "long", day: "numeric", month: "long" });
  const title = t(greetingKey(now), { name: firstName });

  if (!society) {
    return (
      <div className="space-y-6">
        <PageHeader title={title} description={todayText} />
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

  const [statements, today] = await Promise.all([getMyDues(supabase, society.id), getResidentToday(supabase, society.id)]);
  const flatMembership = active.find((m) => m.society?.id === society.id && m.unit);
  const owing = statements.filter((s) => statementView(s).total_paise > 0);
  const needsYou = owing.length + today.polls.length;

  return (
    <div className="space-y-8">
      <PageHeader
        title={title}
        description={`${society.name}${flatMembership?.unit ? ` · ${t("shell.flat", { flat: flatLabel(flatMembership.unit) })}` : ""} · ${todayText}`}
        actions={
          // Desktop already has this in the top bar.
          <Link href="/complaints/new" className={cn(buttonVariants(), "gap-2 sm:hidden")}>
            <Plus className="size-4" aria-hidden="true" /> {t("shell.reportProblem")}
          </Link>
        }
      />

      <section aria-labelledby="needs-you" className="space-y-3">
        <h2 id="needs-you" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("today.needsYou")}</h2>
        {needsYou === 0 && (
          <p className="flex items-center gap-2 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            <CheckCircle2 className="size-5 shrink-0 text-brand" aria-hidden="true" />
            {statements.length === 0 ? t("today.noFlat") : t("today.allClear")}
          </p>
        )}
        {owing.map((s) => (
          <DuesCard key={s.unit_id} s={s} t={t} locale={locale} showFlat={statements.length > 1} />
        ))}
        {today.polls.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5">
            <div className="flex min-w-0 items-start gap-3">
              <Vote className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium">{t("today.pollTitle", { question: p.question })}</p>
                <p className="text-sm text-muted-foreground">
                  {t("today.pollMeta", { date: fmt.short(p.closes_at), percent: percent(p.flats_voted, p.flats_total) })}
                </p>
              </div>
            </div>
            <Link href={`/polls#${p.id}`} className={cn(buttonVariants({ variant: "outline" }), "min-h-11 bg-card")}>{t("today.vote")}</Link>
          </div>
        ))}
      </section>

      {aiPhotoEnabled() && <AskAangan />}

      <SectionCard title={t("today.complaints")} href="/complaints" linkLabel={t("nav.complaints")}>
        <Complaints today={today} t={t} now={now} />
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <SectionCard title={t("today.society", { society: society.name })} href="/transparency" linkLabel={t("today.seeEveryRupee")}>
          <MonthLine today={today} t={t} />
        </SectionCard>

        <SectionCard title={t("today.latestNotice")} href="/notices" linkLabel={t("nav.notices")}>
          {today.notice ? (
            <Link href="/notices" className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-muted/60">
              {today.notice.pinned ? <Pin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" /> : <Megaphone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
              <span className="min-w-0 flex-1">
                <span className={cn("line-clamp-2 text-sm", !today.notice.read && "font-medium")}>{today.notice.title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{fmt.short(today.notice.created_at)}</span>
              </span>
              {!today.notice.read && <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-strong">{t("today.noticeNew")}</span>}
            </Link>
          ) : (
            <EmptyRow>{t("today.noticeEmpty")}</EmptyRow>
          )}
        </SectionCard>
      </div>

      {isCommittee(memberships) && (
        <Link
          href="/committee"
          className="flex items-center justify-between gap-4 rounded-xl border bg-brand-soft p-5 text-brand-strong transition-colors hover:border-brand/40"
        >
          <span>
            <span className="block text-sm font-semibold">{t("today.committeeToday")}</span>
            <span className="block text-sm opacity-80">{t("today.committeeTodayHint")}</span>
          </span>
          <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/** One flat's dues with their working: the lines add up to the one "To pay" amount (the same as the Dues screen). */
function DuesCard({ s, t, locale, showFlat }: { s: DuesStatement; t: Translate; locale: Locale; showFlat: boolean }) {
  const fmt = dateFormats(locale);
  const v = statementView(s);
  return (
    <section aria-labelledby={`due-${s.unit_id}`} className="space-y-4 rounded-xl border bg-card p-5">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 id={`due-${s.unit_id}`} className="text-sm font-medium text-muted-foreground">
            {showFlat ? `${t("today.flatDues", { flat: statementFlat(s) })} · ` : ""}{t("dues.toPay")}
          </h3>
          {v.overdue ? (
            <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-destructive">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              {t("dues.overdueSince", { date: fmt.short(v.overdue.since) })} · {lateText(t, v.overdue.days)}
            </p>
          ) : v.next_due ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{v.next_due === s.today ? t("dues.dueToday") : t("dues.dueOn", { date: fmt.date(v.next_due) })}</p>
          ) : null}
        </div>
        <p className="text-3xl font-semibold tabular-nums">{formatRupees(v.total_paise)}</p>
      </div>
      <ul className="divide-y rounded-lg border text-sm">
        {v.lines.map((l) => {
          const label = l.kind === "arrears" ? t("dues.arrears") : l.kind === "advance" ? t("dues.advance") : billName(t, locale, l.invoice);
          return (
            <li key={l.kind === "invoice" ? l.invoice.id : l.kind} className="flex items-baseline justify-between gap-3 px-3 py-2">
              <span className="min-w-0 truncate">{label}</span>
              <span className="shrink-0 tabular-nums">{l.amount_paise < 0 ? `−${formatRupees(-l.amount_paise)}` : formatRupees(l.amount_paise)}</span>
            </li>
          );
        })}
      </ul>
      <Link href={`/dues/pay/${s.unit_id}`} className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-11 w-full whitespace-normal py-2 text-center sm:w-auto")}>
        {t("dues.payAll", { amount: formatRupees(v.total_paise) })}
      </Link>
    </section>
  );
}

/** My open complaints as progress: who, when, and what happens next. */
function Complaints({ today, t, now }: { today: ResidentToday; t: Translate; now: Date }) {
  if (today.tickets.length === 0) return <EmptyRow>{t("today.complaintsEmpty")}</EmptyRow>;
  const more = today.open_tickets - today.tickets.length;
  return (
    <>
      <ul className="divide-y">
        {today.tickets.map((tk) => {
          const track = trackerState({ status: tk.status, staffName: tk.staff_name, etaAt: tk.eta_at, fixedByStaff: tk.fixed_by_staff, now });
          const late = dueStatus(tk.sla_due_at, tk.status).state === "overdue";
          return (
            <li key={tk.id}>
              <Link href={`/complaints/${tk.id}`} className="block space-y-1.5 px-5 py-3.5 transition-colors hover:bg-muted/60">
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-medium">
                    <span className="me-2 text-xs text-muted-foreground tabular-nums">#{tk.number}</span>
                    {tk.title}
                  </span>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLES[tk.status])}>{STATUS_LABELS[tk.status]}</span>
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <TrackerDots
                    total={TRACKER_STEPS.length}
                    current={track.current}
                    label={t("today.trackerLabel", { number: tk.number, step: Math.min(track.current + 1, TRACKER_STEPS.length), total: TRACKER_STEPS.length })}
                  />
                  <span>{t(track.line, track.vars)}</span>
                  {late && <span className="font-medium text-destructive">{t("today.overdueTicket")}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {more > 0 && (
        <p className="border-t px-5 py-3 text-sm">
          <Link href="/complaints" className="font-medium text-brand hover:underline">{t("today.complaintsMore", { count: more })}</Link>
        </p>
      )}
    </>
  );
}

/** "76% collected · 9 fixed · ₹1.5L spent", with the bar. */
function MonthLine({ today, t }: { today: ResidentToday; t: Translate }) {
  const m = today.month;
  if (m.billed_paise === 0 && m.spent_paise === 0 && m.fixed === 0) return <EmptyRow>{t("today.monthEmpty")}</EmptyRow>;
  const rate = percent(m.collected_paise, m.billed_paise);
  const line = m.spent_paise > 0
    ? t("today.monthLine", { rate, fixed: m.fixed, spent: formatRupees(m.spent_paise) })
    : t("today.monthLineNoSpend", { rate, fixed: m.fixed });
  return (
    <div className="space-y-3 p-5">
      <p className="text-sm font-medium">{line}</p>
      <Progress value={rate} label={t("today.collectedOf", { rate, billed: formatRupees(m.billed_paise) })} />
    </div>
  );
}
