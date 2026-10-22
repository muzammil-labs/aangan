import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Users, ChevronLeft, CircleDot, MessageSquare, RotateCcw, UserCheck, Wrench, type LucideIcon } from "lucide-react";
import { Alert, cn, Label, NativeSelect, Textarea } from "@aangan/ui";
import { SectionCard } from "@/components/app/dashboard";
import { SubmitButton } from "@/components/app/submit-button";
import { signedPhotoUrls } from "@/lib/photos";
import { STATUS_STYLES, requireSociety, statusLabel } from "@/lib/society";
import { categoryLabel, dueText, placeLabel } from "@/lib/complaints";
import { closeTicket, commentTicket, supportComplaint, updateTicket } from "./actions";
import { ShareCard } from "./share-card";
import { TriageCard } from "./triage-card";
import { ProgressTracker } from "@/components/app/progress-tracker";
import { TRACKER_STEPS, trackerState } from "@/lib/tracker";
import { getLocale, getT } from "@/lib/i18n-server";
import { intlTag, type Locale, type Translate } from "@/lib/i18n";
import { dueStatus } from "@aangan/core";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("complaints.meta.detail") };
}

type Ticket = {
  id: string; number: number; title: string; description: string | null; status: string; area: string; priority: string;
  category_key: string; raised_by: string; created_at: string; sla_due_at: string; rating: number | null;
  assigned_staff_id: string | null;
  eta_at: string | null;
  unit: { number: string; block: { name: string } | null } | null;
  category: { label: string } | null;
  staff: { name: string } | null;
};
type Event = { id: string; kind: string; note: string | null; data: Record<string, unknown>; created_at: string; actor: { full_name: string } | null };

const EVENT_TEXT: Record<string, (e: Event, t: Translate, locale: Locale) => string> = {
  created: (_e, t) => t("complaints.event.created"),
  assigned: (e, t) => t("complaints.event.assigned", { name: String(e.data.staff ?? t("complaints.event.staffFallback")) }),
  status: (e, t, locale) =>
    e.data.status === "resolved"
      ? e.data.no_photo ? t("complaints.event.fixedNoPhoto") : t("complaints.event.fixed")
      : e.data.status === "in_progress"
        ? typeof e.data.eta === "string" ? t("complaints.event.onTheWay", { time: clock(e.data.eta, locale) }) : t("complaints.event.started")
        : t("complaints.event.updated"),
  comment: (_e, t) => t("complaints.event.reply"),
  reopened: (_e, t) => t("complaints.event.reopened"),
  closed: (e, t) => t("complaints.event.closed", { rating: String(e.data.rating) }),
  escalated: (_e, t) => t("complaints.event.escalated"),
  photo: (_e, t) => t("complaints.event.photo"),
  link_issued: (e, t) => t("complaints.event.linkIssued", { name: String(e.data.staff ?? t("complaints.event.staffFallback")) }),
  link_revoked: (e, t) => (e.data.reason === "reissued" ? t("complaints.event.linkReplaced") : t("complaints.event.linkStopped")),
};
const clock = (iso: string, locale: Locale) => new Date(iso).toLocaleTimeString(intlTag(locale), { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
/** Who did it: the person, or the staff member acting from their job link. */
const actorName = (e: Event, t: Translate) =>
  e.actor?.full_name ?? (typeof e.data.staff === "string" && (e.data.via === "link" || e.kind === "photo") ? e.data.staff : e.kind === "escalated" ? "Aangan" : t("complaints.event.actorCommittee"));
const EVENT_ICON: Record<string, LucideIcon> = {
  created: CircleDot,
  assigned: UserCheck,
  status: Wrench,
  comment: MessageSquare,
  reopened: RotateCcw,
  closed: CheckCircle2,
  escalated: AlertTriangle,
};

const when = (iso: string, locale: Locale) => new Date(iso).toLocaleString(intlTag(locale), { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-end font-medium">{children}</dd>
    </div>
  );
}

export default async function ComplaintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ photo?: string; metoo?: string }> }) {
  const { id } = await params;
  const { photo, metoo } = await searchParams;
  const { supabase, user, society, can } = await requireSociety();
  const { data } = await supabase
    .from("tickets")
    .select("id, number, title, description, status, area, priority, category_key, raised_by, created_at, sla_due_at, rating, assigned_staff_id, eta_at, unit:units(number, block:blocks(name)), category:ticket_categories(label), staff:staff(name)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const t = data as unknown as Ticket;
  const manager = can("tickets.manage");
  const isRaiser = t.raised_by === user.id;

  const showShare = manager && !!t.assigned_staff_id && t.status !== "closed";
  const [{ data: events }, { data: media }, { data: staff }, { data: supporters }, { data: liveLink }, tr, locale] = await Promise.all([
    supabase.from("ticket_events").select("id, kind, note, data, created_at, actor:profiles(full_name)").eq("ticket_id", id).order("created_at"),
    supabase.from("ticket_media").select("path, kind").eq("ticket_id", id).order("created_at"),
    manager && society ? supabase.from("staff").select("id, name").eq("society_id", society.id).eq("active", true).order("name") : Promise.resolve({ data: [] }),
    supabase.from("ticket_supporters").select("profile_id").eq("ticket_id", id),
    showShare
      ? supabase.from("job_links").select("created_at, expires_at").eq("ticket_id", id).is("revoked_at", null).maybeSingle()
      : Promise.resolve({ data: null }),
    getT(),
    getLocale(),
  ]);
  const live = liveLink as { created_at: string; expires_at: string } | null;
  const others = (supporters ?? []).length;
  const iSupport = (supporters ?? []).some((s) => s.profile_id === user.id);
  const canSupport = t.area === "common" && !isRaiser && !iSupport && ["open", "assigned", "in_progress"].includes(t.status);
  const urls = await signedPhotoUrls((media ?? []).map((m) => m.path as string));
  const due = dueStatus(t.sla_due_at, t.status);
  const whenL = (iso: string) => when(iso, locale);
  const photos = (media ?? []).filter((m) => urls[m.path as string]);
  const timeline = (events ?? []) as unknown as Event[];
  const canReply = t.status !== "closed" && (isRaiser || manager || t.area === "unit");
  const lastFix = [...timeline].reverse().find((e) => e.kind === "status" && e.data.status === "resolved");
  const track = trackerState({ status: t.status, staffName: t.staff?.name ?? null, etaAt: t.eta_at, fixedByStaff: lastFix?.data.via === "link" });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/complaints" className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand hover:underline">
          <ChevronLeft className="size-4" aria-hidden="true" /> {tr("complaints.detail.all")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLES[t.status])}>{statusLabel(tr, t.status)}</span>
          {due.state === "overdue" && <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">{tr("complaints.detail.overdue")}</span>}
          {(t.priority === "urgent" || t.priority === "high") && due.state !== "done" && (
            <span className="rounded-full bg-marigold-soft px-2.5 py-1 text-xs font-medium text-marigold-strong">{tr("complaints.detail.priority", { level: tr(`triage.severities.${t.priority as "high" | "urgent"}`) })}</span>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
          <span className="text-muted-foreground">#{t.number}</span> {t.title}
        </h1>
      </div>

      <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
        <ProgressTracker steps={TRACKER_STEPS.map((k) => tr(k))} current={track.current} label={tr("tracker.label")} />
        <p className={cn("text-sm", track.line === "tracker.late" ? "font-medium text-warning" : "text-muted-foreground")}>
          {tr(track.line, track.vars)}
        </p>
      </section>

      {metoo && (
        <Alert variant="success">{tr("complaints.detail.metoo", { count: others + 1 })}</Alert>
      )}
      {canSupport && (
        <form action={supportComplaint} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand-soft/60 p-4">
          <p className="flex items-center gap-2 text-sm text-brand-strong">
            <Users className="size-4 shrink-0" aria-hidden="true" /> {tr("complaints.detail.supportAsk")}
          </p>
          <input type="hidden" name="ticket" value={t.id} />
          <SubmitButton size="sm" variant="outline" className="bg-card">{tr("complaints.detail.supportBtn")}</SubmitButton>
        </form>
      )}
      {photo === "failed" && <Alert variant="warning">{tr("complaints.detail.photoFailed")}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start [&>*]:min-w-0">
        <div className="space-y-6">
          {(t.description || photos.length > 0) && (
            <SectionCard title={tr("complaints.detail.reported")}>
              <div className="space-y-4 p-5">
                {t.description && <p className="whitespace-pre-line text-sm leading-relaxed">{t.description}</p>}
                {photos.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {photos.map((m) => (
                      <figure key={m.path as string} className="overflow-hidden rounded-lg border bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                        <img src={urls[m.path as string]} alt={m.kind === "after" ? tr("complaints.detail.photoAfterAlt") : tr("complaints.detail.photoProblemAlt")} className="aspect-square w-full object-cover" />
                        <figcaption className="bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground">{m.kind === "after" ? tr("complaints.detail.captionAfter") : tr("complaints.detail.captionBefore")}</figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {isRaiser && t.status === "resolved" && (
            <section className="space-y-3 rounded-xl border border-brand/30 bg-brand-soft p-5 text-brand-strong">
              <div>
                <h2 className="text-base font-semibold">{tr("complaints.detail.fixedTitle")}</h2>
                <p className="text-sm opacity-80">{tr("complaints.detail.fixedBody")}</p>
              </div>
              <form action={closeTicket} className="space-y-3">
                <input type="hidden" name="ticket" value={t.id} />
                <fieldset className="flex flex-wrap gap-2" aria-label={tr("complaints.detail.rating")}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className="flex size-11 cursor-pointer items-center justify-center rounded-lg border border-input bg-card text-sm font-medium text-foreground has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
                      <input type="radio" name="rating" value={n} className="sr-only" defaultChecked={n === 5} />
                      {n}★
                    </label>
                  ))}
                </fieldset>
                <Textarea name="note" rows={2} maxLength={2000} placeholder={tr("complaints.detail.ratingNote")} className="bg-card text-foreground" />
                <div className="flex flex-wrap gap-2">
                  <SubmitButton name="decision" value="confirm">{tr("complaints.detail.yesFixed")}</SubmitButton>
                  <SubmitButton name="decision" value="reopen" variant="outline">{tr("complaints.detail.noReopen")}</SubmitButton>
                </div>
              </form>
            </section>
          )}

          <SectionCard title={tr("complaints.detail.timeline")}>
            <ol className="space-y-0 px-5 py-4">
              {timeline.map((e, i) => {
                const Icon = EVENT_ICON[e.kind] ?? CircleDot;
                return (
                  <li key={e.id} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < timeline.length - 1 && <span className="absolute start-4 top-8 bottom-0 w-px -translate-x-1/2 bg-border" aria-hidden="true" />}
                    <span className={cn("relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-full", e.kind === "closed" ? "bg-brand text-primary-foreground" : e.kind === "escalated" ? "bg-destructive/10 text-destructive" : "bg-brand-soft text-brand")}>
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5 text-sm">
                      <p className="font-medium">{(EVENT_TEXT[e.kind] ?? (() => e.kind))(e, tr, locale)}</p>
                      {e.note && <p className="mt-1 whitespace-pre-line rounded-lg bg-muted px-3 py-2">{e.note}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{actorName(e, tr)} · {whenL(e.created_at)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {canReply && (
              <form action={commentTicket} className="space-y-2 border-t bg-muted/40 p-5">
                <input type="hidden" name="ticket" value={t.id} />
                <Label htmlFor="reply">{tr("complaints.detail.replyLabel")}</Label>
                <Textarea id="reply" name="note" rows={2} required maxLength={2000} className="bg-card" />
                <SubmitButton variant="outline" className="bg-card">{tr("complaints.detail.sendReply")}</SubmitButton>
              </form>
            )}
          </SectionCard>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24">
          <SectionCard title={tr("complaints.detail.details")}>
            <dl className="divide-y px-5">
              <Fact label={tr("complaints.detail.factStatus")}>{statusLabel(tr, t.status)}</Fact>
              <Fact label={tr("complaints.detail.factCategory")}>{categoryLabel(tr, t.category_key)}</Fact>
              <Fact label={tr("complaints.detail.factWhere")}>{t.area === "common" || !t.unit ? tr("job.common") : placeLabel(tr, t)}</Fact>
              <Fact label={tr("complaints.detail.factRaised")}>{whenL(t.created_at)}</Fact>
              <Fact label={due.state === "done" ? tr("complaints.detail.factTargetWas") : tr("complaints.detail.factFixBy")}>
                <span className={due.state === "overdue" ? "text-destructive" : due.state === "due_soon" ? "text-warning" : undefined}>{due.state === "done" ? whenL(t.sla_due_at) : dueText(tr, locale, due)}</span>
              </Fact>
              {t.area === "common" && <Fact label={tr("complaints.detail.factFlats")}>{others + 1}</Fact>}
              <Fact label={tr("complaints.detail.factAssigned")}>{t.staff?.name ?? <span className="font-normal text-muted-foreground">{tr("complaints.detail.factNotYet")}</span>}</Fact>
              {t.rating && <Fact label={tr("complaints.detail.factRating")}>{tr("complaints.detail.ratingValue", { n: t.rating })}</Fact>}
            </dl>
          </SectionCard>

          {manager && t.status !== "closed" && (
            <TriageCard
              ticketId={t.id}
              staff={(staff ?? []).map((s) => ({ id: s.id as string, name: s.name as string }))}
              labels={{
                title: tr("triage.title"),
                intro: tr("triage.intro"),
                suggest: tr("triage.suggest"),
                suggesting: tr("triage.suggesting"),
                fromAi: tr("triage.fromAi"),
                fromRules: tr("triage.fromRules"),
                severity: tr("triage.severity"),
                severities: {
                  low: tr("triage.severities.low"),
                  normal: tr("triage.severities.normal"),
                  high: tr("triage.severities.high"),
                  urgent: tr("triage.severities.urgent"),
                },
                safety: tr("triage.safety"),
                staff: tr("triage.staff"),
                nobody: tr("triage.nobody"),
                reply: tr("triage.reply"),
                use: tr("triage.use"),
                dismiss: tr("triage.dismiss"),
                used: tr("triage.used"),
                dismissed: tr("triage.dismissed"),
              }}
            />
          )}

          {showShare && t.staff && (
            <ShareCard
              ticketId={t.id}
              labels={{
                title: tr("share.title", { name: t.staff.name }),
                intro: tr("share.intro", { name: t.staff.name }),
                create: tr("share.create", { name: t.staff.name }),
                creating: tr("share.creating"),
                whatsapp: tr("share.whatsapp"),
                copy: tr("share.copy"),
                copied: tr("share.copied"),
                revoke: tr("share.revoke"),
                shownOnce: tr("share.shownOnce"),
                live: live ? tr("share.live", { date: whenL(live.created_at), expires: whenL(live.expires_at) }) : null,
              }}
            />
          )}

          {manager && t.status !== "closed" && (
            <SectionCard title={tr("complaints.update.title")}>
              <form action={updateTicket} className="space-y-3 p-5">
                <input type="hidden" name="ticket" value={t.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="staff">{tr("complaints.update.assign")}</Label>
                  <NativeSelect id="staff" name="staff" defaultValue={t.assigned_staff_id ?? ""}>
                    <option value="">{(staff ?? []).length ? tr("complaints.update.keep") : tr("complaints.update.addStaff")}</option>
                    {(staff ?? []).map((s) => (<option key={s.id as string} value={s.id as string}>{s.name as string}</option>))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="status">{tr("complaints.update.status")}</Label>
                  <NativeSelect id="status" name="status" defaultValue={t.status === "open" ? "assigned" : t.status === "assigned" ? "in_progress" : "resolved"}>
                    <option value="assigned">{tr("complaints.status.assigned")}</option>
                    <option value="in_progress">{tr("complaints.status.in_progress")}</option>
                    <option value="resolved">{tr("complaints.due.fixed")}</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="note">{tr("complaints.update.note")}</Label>
                  <Textarea id="note" name="note" rows={2} maxLength={2000} placeholder={tr("complaints.update.optional")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="after-photo">{tr("complaints.update.photo")}</Label>
                  <input
                    id="after-photo"
                    name="photo"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="block w-full text-sm file:me-3 file:min-h-9 file:rounded-lg file:border file:bg-card file:px-3 file:text-sm file:font-medium"
                  />
                </div>
                <SubmitButton className="w-full">{tr("complaints.update.save")}</SubmitButton>
              </form>
            </SectionCard>
          )}
        </aside>
      </div>
    </div>
  );
}
