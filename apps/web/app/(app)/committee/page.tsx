import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { AlertTriangle, CreditCard, IndianRupee, Megaphone, Receipt, Wrench } from "lucide-react";
import { absoluteUrl } from "@aangan/config";
import { dueStatus, flatLabel, formatRupees } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { CopyButton } from "@/components/app/copy-button";
import { EmptyRow, Progress, SectionCard, StatCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { SetupChecklist } from "@/components/app/setup-checklist";
import { SubmitButton } from "@/components/app/submit-button";
import { requireCommittee } from "@/lib/committee";
import { dateLabel } from "@/lib/money";
import { getT } from "@/lib/i18n-server";
import { decideMembership, regenerateInvite } from "./actions";
import { SignOffForm } from "./sign-off-form";

export const metadata: Metadata = { title: "Committee" };

type Unit = { number: string; block: { name: string } | null };
type Pending = { id: string; relation: string; created_at: string; profile: { full_name: string; email: string | null } | null; unit: Unit | null };
type Waiting = { id: string; utr: string; amount_paise: number; paid_on: string; unit: Unit | null };
type Late = { id: string; number: number; title: string; status: string; sla_due_at: string | null; area: string; unit: Unit | null };
type Summary = { billed_paise: number; collected_paise: number; outstanding_paise: number; collection_rate: number | null };
type Defaulter = { days_overdue: number };

const OPEN = ["open", "assigned", "in_progress"];
const countOf = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

export default async function CommitteePage() {
  const { supabase, society, can } = await requireCommittee();
  const now = new Date();
  const nowIso = now.toISOString();
  const money = can("billing.manage") || can("payments.confirm");

  const [{ data: soc }, { data: pending }, { data: balances }, openCount, overdueCount, { data: lateRows }, { data: waitingRows }, waitingCount, summary, defaulters, unitCount, ruleCount, invoiceCount, residentCount, noticeCount, baselineCount] =
    await Promise.all([
      supabase.from("societies").select("invite_code, upi_id").eq("id", society.id).single(),
      supabase
        .from("memberships")
        .select("id, relation, created_at, profile:profiles!memberships_profile_id_fkey(full_name, email), unit:units(number, block:blocks(name))")
        .eq("society_id", society.id)
        .eq("status", "pending")
        .order("created_at"),
      can("billing.manage")
        ? supabase.from("opening_balances").select("amount_paise, signed_off_at, imported_by").eq("society_id", society.id)
        : Promise.resolve({ data: null }),
      countOf(supabase.from("tickets").select("id", { count: "exact", head: true }).eq("society_id", society.id).in("status", OPEN)),
      countOf(supabase.from("tickets").select("id", { count: "exact", head: true }).eq("society_id", society.id).in("status", OPEN).lt("sla_due_at", nowIso)),
      supabase
        .from("tickets")
        .select("id, number, title, status, sla_due_at, area, unit:units(number, block:blocks(name))")
        .eq("society_id", society.id)
        .in("status", OPEN)
        .lt("sla_due_at", nowIso)
        .order("sla_due_at")
        .limit(4),
      money
        ? supabase.from("utr_submissions").select("id, utr, amount_paise, paid_on, unit:units(number, block:blocks(name))").eq("society_id", society.id).eq("status", "submitted").order("created_at").limit(4)
        : Promise.resolve({ data: [] }),
      money ? countOf(supabase.from("utr_submissions").select("id", { count: "exact", head: true }).eq("society_id", society.id).eq("status", "submitted")) : 0,
      supabase.rpc("collection_summary", { p_society: society.id, p_period: nowIso.slice(0, 10) }).maybeSingle<Summary>(),
      money ? supabase.rpc("defaulters", { p_society: society.id }) : Promise.resolve({ data: null }),
      countOf(supabase.from("units").select("id", { count: "exact", head: true }).eq("society_id", society.id)),
      countOf(supabase.from("billing_rules").select("id", { count: "exact", head: true }).eq("society_id", society.id)),
      countOf(supabase.from("invoices").select("id", { count: "exact", head: true }).eq("society_id", society.id)),
      countOf(supabase.from("memberships").select("id", { count: "exact", head: true }).eq("society_id", society.id).eq("status", "active").not("unit_id", "is", null)),
      countOf(supabase.from("notices").select("id", { count: "exact", head: true }).eq("society_id", society.id).is("deleted_at", null)),
      can("billing.manage") ? countOf(supabase.from("society_baselines").select("id", { count: "exact", head: true }).eq("society_id", society.id)) : 1,
    ]);
  const t = await getT();

  const inviteUrl = absoluteUrl(`/join/${soc?.invite_code}`);
  const qrSvg = await QRCode.toString(inviteUrl, { type: "svg", margin: 1, width: 192 });
  const unsigned = (balances ?? []).filter((b) => !b.signed_off_at);
  const owing = unsigned.filter((b) => Number(b.amount_paise) > 0);
  const ahead = unsigned.filter((b) => Number(b.amount_paise) < 0);
  const owingTotal = owing.reduce((s, b) => s + Number(b.amount_paise), 0);
  const aheadTotal = -ahead.reduce((s, b) => s + Number(b.amount_paise), 0);
  const importerIds = [...new Set(unsigned.map((b) => b.imported_by).filter((id): id is string => !!id))];
  const { data: importers } = importerIds.length
    ? await supabase.from("profiles").select("full_name").in("id", importerIds)
    : { data: [] as { full_name: string }[] };
  const importerNames = (importers ?? []).map((p) => p.full_name).join(", ");
  const sum = summary.data;
  const rate = Math.round(Number(sum?.collection_rate ?? 0));
  const overdueFlats = ((defaulters.data ?? []) as Defaulter[]).filter((d) => d.days_overdue > 0).length;
  const late = (lateRows ?? []) as unknown as Late[];
  const waiting = (waitingRows ?? []) as unknown as Waiting[];
  const requests = (pending ?? []) as unknown as Pending[];
  const steps = [
    { key: "flats", title: "Add your flats", body: "Upload the flat list (blocks, numbers, areas) from a spreadsheet.", href: "/committee/flats", done: unitCount > 0 },
    { key: "balances", title: t("setup.stepBalancesTitle"), body: t("setup.stepBalancesBody"), href: "/committee/flats#balances", done: unitCount > 0 && unsigned.length === 0 },
    { key: "baseline", title: t("setup.stepBaselineTitle"), body: t("setup.stepBaselineBody"), href: "/committee/baseline", done: baselineCount > 0 },
    { key: "upi", title: "Set the society's UPI ID", body: "Where residents pay. Use the society account, never a personal one.", href: "/committee/billing", done: !!soc?.upi_id },
    { key: "rule", title: "Add the monthly maintenance charge", body: "Per sq ft or the same for every flat.", href: "/committee/billing", done: ruleCount > 0 },
    { key: "invoices", title: "Send the first invoices", body: "One tap creates this month's invoices for every flat.", href: "/committee/billing", done: invoiceCount > 0 },
    { key: "invite", title: "Invite residents", body: "Share the link or QR in your WhatsApp group.", href: "/committee#invite", done: residentCount >= 3 },
    { key: "notice", title: "Post a welcome notice", body: "Tell residents what Aangan is for and how to pay.", href: "/notices", done: noticeCount > 0 },
  ];
  const month = now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Committee overview"
        description={`${society.name} · ${month}`}
        actions={
          <>
            <Link href="/notices" className={cn(buttonVariants({ variant: "outline" }), "gap-2 bg-card")}>
              <Megaphone className="size-4" aria-hidden="true" /> Notices
            </Link>
            {can("billing.manage") && (
              <Link href="/committee/billing" className={cn(buttonVariants(), "gap-2")}>
                <Receipt className="size-4" aria-hidden="true" /> Billing
              </Link>
            )}
          </>
        }
      />
      <CommitteeTabs />
      <SetupChecklist steps={steps} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*]:min-w-0">
        <StatCard
          icon={IndianRupee}
          label="Collected this month"
          value={formatRupees(Number(sum?.collected_paise ?? 0))}
          detail={`${rate}% of ${formatRupees(Number(sum?.billed_paise ?? 0))} billed`}
          footer={<Progress value={rate} label={`${rate}% of this month's dues collected`} />}
          href={money ? "/committee/dues" : undefined}
        />
        <StatCard
          icon={AlertTriangle}
          label="Outstanding"
          value={formatRupees(Number(sum?.outstanding_paise ?? 0))}
          detail={money ? (overdueFlats ? `${overdueFlats} flats past their due date` : "No flat is past its due date") : "Across all flats"}
          tone={overdueFlats ? "marigold" : "neutral"}
          href={money ? "/committee/dues" : undefined}
        />
        <StatCard
          icon={Wrench}
          label="Open complaints"
          value={openCount}
          detail={overdueCount ? `${overdueCount} overdue` : "None overdue"}
          tone={overdueCount ? "danger" : "brand"}
          href="/complaints"
        />
        <StatCard
          icon={CreditCard}
          label="Payments to confirm"
          value={money ? waitingCount : "—"}
          detail={money ? (waitingCount ? "Check them against the bank" : "Queue is clear") : "Treasurer and president only"}
          tone={waitingCount ? "marigold" : "neutral"}
          href={money ? "/committee/payments" : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <SectionCard title="Payments waiting for confirmation" href={money ? "/committee/payments" : undefined} linkLabel="Open queue">
          {!money ? (
            <EmptyRow>Only the treasurer and president confirm payments.</EmptyRow>
          ) : waiting.length === 0 ? (
            <EmptyRow>Nothing waiting. New UPI payments appear here as residents submit them.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {waiting.map((w) => (
                <li key={w.id}>
                  <Link href="/committee/payments" className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/60">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">Flat {w.unit ? flatLabel(w.unit) : "—"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        UTR <span className="font-mono">{w.utr}</span> · paid {dateLabel(w.paid_on)}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{formatRupees(w.amount_paise)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Overdue complaints" href="/complaints">
          {late.length === 0 ? (
            <EmptyRow>Nothing overdue. Every open complaint is within its target time.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {late.map((t) => (
                <li key={t.id}>
                  <Link href={`/complaints/${t.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/60">
                    <span className="w-10 shrink-0 text-xs font-medium text-muted-foreground tabular-nums">#{t.number}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{t.area === "common" || !t.unit ? "Common area" : `Flat ${flatLabel(t.unit)}`}</p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-destructive">{dueStatus(t.sla_due_at, t.status).label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <SectionCard title={`Join requests${requests.length ? ` (${requests.length})` : ""}`}>
          {requests.length === 0 ? (
            <EmptyRow>No one is waiting. Share the invite to bring residents in.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {requests.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.profile?.full_name ?? "Unknown"}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.unit ? `Flat ${flatLabel(p.unit)}` : "No flat"} · {p.relation}
                      {p.profile?.email ? ` · ${p.profile.email}` : ""}
                    </p>
                  </div>
                  {can("members.approve") && (
                    <form action={decideMembership} className="flex gap-2">
                      <input type="hidden" name="membership" value={p.id} />
                      <SubmitButton name="decision" value="reject" variant="outline">Reject</SubmitButton>
                      <SubmitButton name="decision" value="approve">Approve</SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <div id="invite" className="min-w-0 scroll-mt-24">
        <SectionCard title="Invite residents">
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start">
            <div className="w-36 shrink-0 rounded-lg border bg-white p-2 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} aria-label="QR code for the invite link" role="img" />
            <div className="min-w-0 space-y-3">
              <p className="text-sm text-muted-foreground">Share the link in your society&apos;s WhatsApp group, or print the poster for each lobby.</p>
              <p className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">{inviteUrl}</p>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={inviteUrl} />
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Join ${society.name} on Aangan: ${inviteUrl}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent"
                >
                  Share on WhatsApp
                </a>
                <Link href="/committee/poster" className="inline-flex h-10 items-center rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent">
                  Lobby poster
                </Link>
              </div>
              {can("society.manage") && (
                <form action={regenerateInvite}>
                  <button type="submit" className="min-h-8 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                    Make a new link (the old one stops working)
                  </button>
                </form>
              )}
            </div>
          </div>
        </SectionCard>
        </div>
      </div>

      {can("billing.manage") && unsigned.length > 0 && (
        <section className="flex flex-col gap-4 rounded-xl border border-marigold/40 bg-marigold-soft p-5 text-marigold-strong sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">{t("setup.bannerTitle")}</h2>
            <p className="mt-1 text-sm">
              {[
                owing.length > 0 && t("setup.bannerOwe", { count: owing.length, amount: formatRupees(owingTotal) }),
                ahead.length > 0 && t("setup.bannerAdvance", { count: ahead.length, amount: formatRupees(aheadTotal) }),
              ]
                .filter(Boolean)
                .join(" · ")}
              {" · "}
              <Link href="/committee/flats#balances" className="font-medium underline underline-offset-2">
                {t("setup.bannerCheck")}
              </Link>
            </p>
            {importerNames && <p className="mt-1 text-sm">{t("setup.bannerImporter", { name: importerNames })}</p>}
          </div>
          <SignOffForm label={t("setup.signOff")} pendingLabel={t("setup.signingOff")} />
        </section>
      )}
    </div>
  );
}
