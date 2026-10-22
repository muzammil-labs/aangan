import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleAlert, CircleHelp } from "lucide-react";
import { Input, Label } from "@aangan/ui";
import { SubmitButton } from "@/components/app/submit-button";
import { isPlatformAdmin, requireUser } from "@/lib/auth";
import { todayIst } from "@/lib/dues";
import { buildMetrics, periodFrom, type PilotReview } from "@/lib/pilot-review";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Pilot review", robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Platform admins only. The pilot's day-30 numbers for one society, each beside its target and the baseline the
 * committee handed over (migration 0035). Counts only: no names and no per-person activity. English only, like /admin.
 */
export default async function PilotReviewPage({ params, searchParams }: { params: Promise<{ society: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { user } = await requireUser();
  if (!isPlatformAdmin(user.email)) notFound();
  const { society } = await params;
  if (!UUID.test(society)) notFound();
  const period = periodFrom(await searchParams, todayIst());

  const admin = createAdminClient();
  const [{ data: soc }, { data: review, error }] = await Promise.all([
    admin.from("societies").select("name").eq("id", society).maybeSingle(),
    admin.rpc("pilot_review", { p_society: society, p_from: period.from, p_to: period.to }),
  ]);
  if (!soc) notFound();
  if (error || !review) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-destructive">Couldn&apos;t work out the numbers. Try again.</p>
      </div>
    );
  }
  const r = review as PilotReview;
  const metrics = buildMetrics(r);
  const Icon = { met: CheckCircle2, short: CircleAlert, unknown: CircleHelp };
  const tone = { met: "text-brand", short: "text-destructive", unknown: "text-muted-foreground" };
  const word = { met: "Target met", short: "Below target", unknown: "Not enough data" };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/admin" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Platform admin
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pilot review · {soc.name}</h1>
        <p className="text-sm text-muted-foreground">{r.period.from} to {r.period.to}</p>
      </div>

      <form className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="space-y-1.5">
          <Label htmlFor="from">From</Label>
          <Input id="from" name="from" type="date" defaultValue={period.from} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="to">To</Label>
          <Input id="to" name="to" type="date" defaultValue={period.to} required />
        </div>
        <SubmitButton variant="outline">Show</SubmitButton>
      </form>

      <ul className="divide-y rounded-xl border bg-card">
        {metrics.map((m) => {
          const V = Icon[m.verdict];
          return (
            <li key={m.key} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{m.label}</p>
                <p className="text-sm text-muted-foreground">
                  Target: {m.target}{m.baseline ? ` · Baseline: ${m.baseline}` : ""}
                </p>
              </div>
              <div className="text-end">
                <p className="text-2xl font-semibold tabular-nums">{m.value}</p>
                <p className={`inline-flex items-center gap-1 text-sm ${tone[m.verdict]}`}>
                  <V className="size-4" aria-hidden="true" /> {word[m.verdict]}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      <section className="rounded-xl border bg-card p-4 text-sm">
        <h2 className="font-semibold">Counts behind these</h2>
        <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
          <div className="flex justify-between"><dt className="text-muted-foreground">Flats</dt><dd className="tabular-nums">{r.households.flats}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Joined</dt><dd className="tabular-nums">{r.households.joined}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Active in 7 days</dt><dd className="tabular-nums">{r.households.active_7d}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Invoices due</dt><dd className="tabular-nums">{r.dues.invoices}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Paid in full</dt><dd className="tabular-nums">{r.dues.paid}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Paid by the due date</dt><dd className="tabular-nums">{r.dues.paid_on_time}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Complaints raised</dt><dd className="tabular-nums">{r.complaints.raised}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Fixed</dt><dd className="tabular-nums">{r.complaints.fixed}</dd></div>
        </dl>
        <p className="mt-3 text-muted-foreground">
          {r.baseline ? `Baseline from ${r.baseline.period_start} to ${r.baseline.period_end}: ${r.baseline.source}.` : "No baseline recorded yet: ask the committee to add it in Committee, Setup."}
          {" "}Flats active means a complaint, payment, vote or booking in the last 7 days. Payments by advance are not counted as paid by the due date.
        </p>
      </section>
    </div>
  );
}
