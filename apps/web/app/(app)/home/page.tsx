import type { Metadata } from "next";
import Link from "next/link";
import { Clock, QrCode, Shield } from "lucide-react";
import { formatRupees, flatLabel } from "@aangan/core";
import { EmptyState } from "@/components/app/empty-state";
import { getMemberships, getProfile, isCommittee, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const { supabase, user } = await requireUser();
  await supabase.rpc("claim_role_grants");
  const [profile, memberships] = await Promise.all([getProfile(user.id), getMemberships(user.id)]);
  const active = memberships.filter((m) => m.status === "active");
  const pending = memberships.filter((m) => m.status === "pending");
  const firstName = profile?.full_name.split(" ")[0] ?? "there";
  const societyId = active[0]?.society?.id;
  const { data: summary } = societyId
    ? await supabase
        .rpc("collection_summary", { p_society: societyId, p_period: new Date().toISOString().slice(0, 10) })
        .maybeSingle<{ billed_paise: number; collected_paise: number; collection_rate: number | null }>()
    : { data: null };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Hello, {firstName}</h1>

      {active.map((m) => (
        <section key={m.id} className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">Your society</p>
          <p className="mt-1 text-lg font-semibold">{m.society?.name}</p>
          {m.unit && (
            <p className="text-sm text-muted-foreground">
              Flat {flatLabel(m.unit)} · {m.relation}
            </p>
          )}
        </section>
      ))}

      {summary && Number(summary.billed_paise) > 0 && (
        <section className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">This month in your society</p>
          <p className="mt-1 text-lg font-semibold">
            {formatRupees(Number(summary.collected_paise))} collected of {formatRupees(Number(summary.billed_paise))}
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${summary.collection_rate ?? 0}% collected`}>
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Number(summary.collection_rate ?? 0))}%` }} />
          </div>
        </section>
      )}

      {pending.map((m) => (
        <section key={m.id} className="flex items-start gap-3 rounded-xl border bg-marigold-soft p-5 text-marigold-strong">
          <Clock className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Waiting for approval</p>
            <p className="text-sm">Your committee will approve your request to join. You&apos;ll be notified.</p>
          </div>
        </section>
      ))}

      {memberships.length === 0 && (
        <EmptyState
          icon={QrCode}
          title="Join your society"
          body="Scan the QR code in your building's lobby, or open the invite link your committee shared."
        />
      )}

      {isCommittee(memberships) && (
        <Link href="/committee" className="flex items-center gap-3 rounded-xl border bg-card p-5 hover:bg-accent transition-colors">
          <Shield className="size-5 text-brand" aria-hidden="true" />
          <span className="font-medium">Committee tools</span>
        </Link>
      )}
    </div>
  );
}
