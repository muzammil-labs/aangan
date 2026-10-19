import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, cn, Label, NativeSelect, Textarea } from "@aangan/ui";
import { signedPhotoUrls } from "@/lib/photos";
import { STATUS_LABELS, STATUS_STYLES, requireSociety } from "@/lib/society";
import { closeTicket, commentTicket, updateTicket } from "./actions";
import { dueStatus, flatLabel, PRIORITY_LABELS } from "@aangan/core";

export const metadata: Metadata = { title: "Complaint" };

type Ticket = {
  id: string; number: number; title: string; description: string | null; status: string; area: string; priority: string;
  category_key: string; raised_by: string; created_at: string; sla_due_at: string; rating: number | null;
  assigned_staff_id: string | null;
  unit: { number: string; block: { name: string } | null } | null;
  category: { label: string } | null;
  staff: { name: string } | null;
};
type Event = { id: string; kind: string; note: string | null; data: Record<string, unknown>; created_at: string; actor: { full_name: string } | null };

const EVENT_TEXT: Record<string, (e: Event) => string> = {
  created: () => "Complaint raised",
  assigned: (e) => `Assigned to ${e.data.staff ?? "staff"}`,
  status: (e) => (e.data.status === "resolved" ? "Marked fixed" : e.data.status === "in_progress" ? "Work started" : "Updated"),
  comment: () => "Reply",
  reopened: () => "Reopened",
  closed: (e) => `Confirmed fixed · rated ${e.data.rating}/5`,
};

export default async function ComplaintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ photo?: string }> }) {
  const { id } = await params;
  const { photo } = await searchParams;
  const { supabase, user, society, can } = await requireSociety();
  const { data } = await supabase
    .from("tickets")
    .select("id, number, title, description, status, area, priority, category_key, raised_by, created_at, sla_due_at, rating, assigned_staff_id, unit:units(number, block:blocks(name)), category:ticket_categories(label), staff:staff(name)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const t = data as unknown as Ticket;
  const manager = can("tickets.manage");
  const isRaiser = t.raised_by === user.id;

  const [{ data: events }, { data: media }, { data: staff }] = await Promise.all([
    supabase.from("ticket_events").select("id, kind, note, data, created_at, actor:profiles(full_name)").eq("ticket_id", id).order("created_at"),
    supabase.from("ticket_media").select("path, kind").eq("ticket_id", id).order("created_at"),
    manager && society ? supabase.from("staff").select("id, name").eq("society_id", society.id).eq("active", true).order("name") : Promise.resolve({ data: [] }),
  ]);
  const urls = await signedPhotoUrls((media ?? []).map((m) => m.path as string));
  const due = dueStatus(t.sla_due_at, t.status);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/complaints" className="text-sm text-primary underline">← All complaints</Link>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLES[t.status])}>{STATUS_LABELS[t.status]}</span>
          {due.state === "overdue" && <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">Overdue</span>}
          {(t.priority === "urgent" || t.priority === "high") && due.state !== "done" && (
            <span className="rounded-full bg-marigold-soft px-2.5 py-1 text-xs font-medium text-marigold-strong">{PRIORITY_LABELS[t.priority]} priority</span>
          )}
          <span className="text-xs text-muted-foreground">{t.category?.label} · {t.area === "common" ? "Common area" : `Flat ${flatLabel(t.unit)}`}</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">#{t.number} {t.title}</h1>
        {t.description && <p className="whitespace-pre-line text-sm">{t.description}</p>}
        <p className="text-xs text-muted-foreground">
          {due.state !== "done" && <span className={due.state === "overdue" ? "font-medium text-destructive" : due.state === "due_soon" ? "font-medium text-warning" : undefined}>{due.label}</span>}
          {due.state !== "done" && t.staff ? " · " : ""}
          {t.staff ? `Assigned to ${t.staff.name}` : ""}
        </p>
      </div>

      {photo === "failed" && <Alert variant="warning">Your complaint was sent, but the photo didn&apos;t upload. You can describe it in a reply.</Alert>}

      {(media ?? []).length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {(media ?? []).map((m) =>
            urls[m.path as string] ? (
              <figure key={m.path as string} className="overflow-hidden rounded-xl border bg-card">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                <img src={urls[m.path as string]} alt={m.kind === "after" ? "Photo after the fix" : "Photo of the problem"} className="aspect-square w-full object-cover" />
                <figcaption className="px-2 py-1 text-xs text-muted-foreground">{m.kind === "after" ? "After" : "Before"}</figcaption>
              </figure>
            ) : null,
          )}
        </div>
      )}

      {manager && t.status !== "closed" && (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">Update</h2>
          <form action={updateTicket} className="space-y-3">
            <input type="hidden" name="ticket" value={t.id} />
            <div className="grid gap-3 sm:grid-cols-2">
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
            </div>
            <Textarea name="note" rows={2} maxLength={2000} placeholder="Note for the resident (optional)" />
            <div className="space-y-1">
              <Label htmlFor="after-photo">Photo after the fix (optional)</Label>
              <input id="after-photo" name="photo" type="file" accept="image/*" capture="environment" className="block text-sm" />
            </div>
            <SubmitButton>Save update</SubmitButton>
          </form>
        </section>
      )}

      {isRaiser && t.status === "resolved" && (
        <section className="space-y-3 rounded-xl border bg-brand-soft p-5 text-brand-strong">
          <h2 className="text-base font-semibold">Is it fixed?</h2>
          <form action={closeTicket} className="space-y-3">
            <input type="hidden" name="ticket" value={t.id} />
            <fieldset className="flex gap-2" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="flex size-11 cursor-pointer items-center justify-center rounded-lg border border-input bg-card text-sm font-medium text-foreground has-[:checked]:bg-primary has-[:checked]:text-primary-foreground">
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

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Timeline</h2>
        <ol className="space-y-3 border-s-2 border-border ps-4">
          {((events ?? []) as unknown as Event[]).map((e) => (
            <li key={e.id} className="text-sm">
              <p className="font-medium">{(EVENT_TEXT[e.kind] ?? (() => e.kind))(e)}</p>
              {e.note && <p className="whitespace-pre-line">{e.note}</p>}
              <p className="text-xs text-muted-foreground">
                {e.actor?.full_name ?? "Committee"} · {new Date(e.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {t.status !== "closed" && (isRaiser || manager || t.area === "unit") && (
        <form action={commentTicket} className="space-y-2">
          <input type="hidden" name="ticket" value={t.id} />
          <Label htmlFor="reply">Reply</Label>
          <Textarea id="reply" name="note" rows={2} required maxLength={2000} />
          <SubmitButton variant="outline">Send reply</SubmitButton>
        </form>
      )}
    </div>
  );
}
