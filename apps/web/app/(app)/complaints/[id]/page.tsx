import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Users, ChevronLeft, CircleDot, MessageSquare, RotateCcw, UserCheck, Wrench, type LucideIcon } from "lucide-react";
import { Alert, cn, Label, NativeSelect, Textarea } from "@aangan/ui";
import { SectionCard } from "@/components/app/dashboard";
import { SubmitButton } from "@/components/app/submit-button";
import { signedPhotoUrls } from "@/lib/photos";
import { STATUS_LABELS, STATUS_STYLES, requireSociety } from "@/lib/society";
import { closeTicket, commentTicket, supportComplaint, updateTicket } from "./actions";
import { ShareCard } from "./share-card";
import { TriageCard } from "./triage-card";
import { ProgressTracker } from "@/components/app/progress-tracker";
import { TRACKER_STEPS, trackerState } from "@/lib/tracker";
import { getT } from "@/lib/i18n-server";
import { dueStatus, flatLabel, PRIORITY_LABELS } from "@aangan/core";

export const metadata: Metadata = { title: "Complaint" };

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

const EVENT_TEXT: Record<string, (e: Event) => string> = {
  created: () => "Complaint raised",
  assigned: (e) => `Assigned to ${e.data.staff ?? "staff"}`,
  status: (e) =>
    e.data.status === "resolved"
      ? e.data.no_photo ? "Marked fixed, without a photo" : "Marked fixed"
      : e.data.status === "in_progress"
        ? typeof e.data.eta === "string" ? `On the way, arriving by ${clock(e.data.eta)}` : "Work started"
        : "Updated",
  comment: () => "Reply",
  reopened: () => "Reopened",
  closed: (e) => `Confirmed fixed · rated ${e.data.rating}/5`,
  escalated: () => "Deadline missed: escalated to the committee",
  photo: () => "Photo of the fix added",
  link_issued: (e) => `Job link sent to ${e.data.staff ?? "staff"}`,
  link_revoked: (e) => (e.data.reason === "reissued" ? "Earlier job link replaced" : "Job link stopped"),
};
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
/** Who did it: the person, or the staff member acting from their job link. */
const actorName = (e: Event) =>
  e.actor?.full_name ?? (typeof e.data.staff === "string" && (e.data.via === "link" || e.kind === "photo") ? e.data.staff : e.kind === "escalated" ? "Aangan" : "Committee");
const EVENT_ICON: Record<string, LucideIcon> = {
  created: CircleDot,
  assigned: UserCheck,
  status: Wrench,
  comment: MessageSquare,
  reopened: RotateCcw,
  closed: CheckCircle2,
  escalated: AlertTriangle,
};

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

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
  const [{ data: events }, { data: media }, { data: staff }, { data: supporters }, { data: liveLink }, tr] = await Promise.all([
    supabase.from("ticket_events").select("id, kind, note, data, created_at, actor:profiles(full_name)").eq("ticket_id", id).order("created_at"),
    supabase.from("ticket_media").select("path, kind").eq("ticket_id", id).order("created_at"),
    manager && society ? supabase.from("staff").select("id, name").eq("society_id", society.id).eq("active", true).order("name") : Promise.resolve({ data: [] }),
    supabase.from("ticket_supporters").select("profile_id").eq("ticket_id", id),
    showShare
      ? supabase.from("job_links").select("created_at, expires_at").eq("ticket_id", id).is("revoked_at", null).maybeSingle()
      : Promise.resolve({ data: null }),
    getT(),
  ]);
  const live = liveLink as { created_at: string; expires_at: string } | null;
  const others = (supporters ?? []).length;
  const iSupport = (supporters ?? []).some((s) => s.profile_id === user.id);
  const canSupport = t.area === "common" && !isRaiser && !iSupport && ["open", "assigned", "in_progress"].includes(t.status);
  const urls = await signedPhotoUrls((media ?? []).map((m) => m.path as string));
  const due = dueStatus(t.sla_due_at, t.status);
  const photos = (media ?? []).filter((m) => urls[m.path as string]);
  const timeline = (events ?? []) as unknown as Event[];
  const canReply = t.status !== "closed" && (isRaiser || manager || t.area === "unit");
  const lastFix = [...timeline].reverse().find((e) => e.kind === "status" && e.data.status === "resolved");
  const track = trackerState({ status: t.status, staffName: t.staff?.name ?? null, etaAt: t.eta_at, fixedByStaff: lastFix?.data.via === "link" });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/complaints" className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand hover:underline">
          <ChevronLeft className="size-4" aria-hidden="true" /> All complaints
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLES[t.status])}>{STATUS_LABELS[t.status]}</span>
          {due.state === "overdue" && <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">Overdue</span>}
          {(t.priority === "urgent" || t.priority === "high") && due.state !== "done" && (
            <span className="rounded-full bg-marigold-soft px-2.5 py-1 text-xs font-medium text-marigold-strong">{PRIORITY_LABELS[t.priority]} priority</span>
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
        <Alert variant="success">Added your flat. The committee can see {others + 1} flats are affected, and you&apos;ll get the updates.</Alert>
      )}
      {canSupport && (
        <form action={supportComplaint} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand-soft/60 p-4">
          <p className="flex items-center gap-2 text-sm text-brand-strong">
            <Users className="size-4 shrink-0" aria-hidden="true" /> Same problem for you? Add your flat so the committee knows how many are affected.
          </p>
          <input type="hidden" name="ticket" value={t.id} />
          <SubmitButton size="sm" variant="outline" className="bg-card">This affects me too</SubmitButton>
        </form>
      )}
      {photo === "failed" && <Alert variant="warning">Your complaint was sent, but the photo didn&apos;t upload. You can describe it in a reply.</Alert>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start [&>*]:min-w-0">
        <div className="space-y-6">
          {(t.description || photos.length > 0) && (
            <SectionCard title="What was reported">
              <div className="space-y-4 p-5">
                {t.description && <p className="whitespace-pre-line text-sm leading-relaxed">{t.description}</p>}
                {photos.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {photos.map((m) => (
                      <figure key={m.path as string} className="overflow-hidden rounded-lg border bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                        <img src={urls[m.path as string]} alt={m.kind === "after" ? "Photo after the fix" : "Photo of the problem"} className="aspect-square w-full object-cover" />
                        <figcaption className="bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground">{m.kind === "after" ? "After the fix" : "Before"}</figcaption>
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
                <h2 className="text-base font-semibold">Is it fixed?</h2>
                <p className="text-sm opacity-80">Confirm to close this complaint, or reopen it and it goes back to the committee.</p>
              </div>
              <form action={closeTicket} className="space-y-3">
                <input type="hidden" name="ticket" value={t.id} />
                <fieldset className="flex flex-wrap gap-2" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className="flex size-11 cursor-pointer items-center justify-center rounded-lg border border-input bg-card text-sm font-medium text-foreground has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
                      <input type="radio" name="rating" value={n} className="sr-only" defaultChecked={n === 5} />
                      {n}★
                    </label>
                  ))}
                </fieldset>
                <Textarea name="note" rows={2} maxLength={2000} placeholder="Anything to add? (optional)" className="bg-card text-foreground" />
                <div className="flex flex-wrap gap-2">
                  <SubmitButton name="decision" value="confirm">Yes, it&apos;s fixed</SubmitButton>
                  <SubmitButton name="decision" value="reopen" variant="outline">No, reopen it</SubmitButton>
                </div>
              </form>
            </section>
          )}

          <SectionCard title="Timeline">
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
                      <p className="font-medium">{(EVENT_TEXT[e.kind] ?? (() => e.kind))(e)}</p>
                      {e.note && <p className="mt-1 whitespace-pre-line rounded-lg bg-muted px-3 py-2">{e.note}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{actorName(e)} · {when(e.created_at)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {canReply && (
              <form action={commentTicket} className="space-y-2 border-t bg-muted/40 p-5">
                <input type="hidden" name="ticket" value={t.id} />
                <Label htmlFor="reply">Add a reply</Label>
                <Textarea id="reply" name="note" rows={2} required maxLength={2000} className="bg-card" />
                <SubmitButton variant="outline" className="bg-card">Send reply</SubmitButton>
              </form>
            )}
          </SectionCard>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24">
          <SectionCard title="Details">
            <dl className="divide-y px-5">
              <Fact label="Status">{STATUS_LABELS[t.status]}</Fact>
              <Fact label="Category">{t.category?.label ?? "Other"}</Fact>
              <Fact label="Where">{t.area === "common" || !t.unit ? "Common area" : `Flat ${flatLabel(t.unit)}`}</Fact>
              <Fact label="Raised">{when(t.created_at)}</Fact>
              <Fact label={due.state === "done" ? "Target was" : "Fix by"}>
                <span className={due.state === "overdue" ? "text-destructive" : due.state === "due_soon" ? "text-warning" : undefined}>{due.state === "done" ? when(t.sla_due_at) : due.label}</span>
              </Fact>
              {t.area === "common" && <Fact label="Flats affected">{others + 1}</Fact>}
              <Fact label="Assigned to">{t.staff?.name ?? <span className="font-normal text-muted-foreground">Not yet</span>}</Fact>
              {t.rating && <Fact label="Rating">{t.rating} out of 5</Fact>}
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
                live: live ? tr("share.live", { date: when(live.created_at), expires: when(live.expires_at) }) : null,
              }}
            />
          )}

          {manager && t.status !== "closed" && (
            <SectionCard title="Update this complaint">
              <form action={updateTicket} className="space-y-3 p-5">
                <input type="hidden" name="ticket" value={t.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="staff">Assign to</Label>
                  <NativeSelect id="staff" name="staff" defaultValue={t.assigned_staff_id ?? ""}>
                    <option value="">{(staff ?? []).length ? "Keep as is" : "Add staff in Committee → Staff"}</option>
                    {(staff ?? []).map((s) => (<option key={s.id as string} value={s.id as string}>{s.name as string}</option>))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="status">Status</Label>
                  <NativeSelect id="status" name="status" defaultValue={t.status === "open" ? "assigned" : t.status === "assigned" ? "in_progress" : "resolved"}>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In progress</option>
                    <option value="resolved">Fixed</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="note">Note for the resident</Label>
                  <Textarea id="note" name="note" rows={2} maxLength={2000} placeholder="Optional" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="after-photo">Photo after the fix</Label>
                  <input
                    id="after-photo"
                    name="photo"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="block w-full text-sm file:me-3 file:min-h-9 file:rounded-lg file:border file:bg-card file:px-3 file:text-sm file:font-medium"
                  />
                </div>
                <SubmitButton className="w-full">Save update</SubmitButton>
              </form>
            </SectionCard>
          )}
        </aside>
      </div>
    </div>
  );
}
