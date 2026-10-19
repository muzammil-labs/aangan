import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import QRCode from "qrcode";
import { absoluteUrl } from "@aangan/config";
import { formatRupees, flatLabel } from "@aangan/core";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { CopyButton } from "@/components/app/copy-button";
import { requireCommittee } from "@/lib/committee";
import { decideMembership, regenerateInvite, signOffBalances } from "./actions";

export const metadata: Metadata = { title: "Committee" };

type Pending = {
  id: string;
  relation: string;
  created_at: string;
  profile: { full_name: string; email: string | null } | null;
  unit: { number: string; block: { name: string } | null } | null;
};

export default async function CommitteePage() {
  const { supabase, society, can } = await requireCommittee();

  const nowIso = new Date().toISOString();
  const [{ data: soc }, { data: pending }, { data: balances }, { count: openCount }, { count: overdueCount }] = await Promise.all([
    supabase.from("societies").select("invite_code").eq("id", society.id).single(),
    supabase
      .from("memberships")
      .select("id, relation, created_at, profile:profiles!memberships_profile_id_fkey(full_name, email), unit:units(number, block:blocks(name))")
      .eq("society_id", society.id)
      .eq("status", "pending")
      .order("created_at"),
    can("billing.manage")
      ? supabase.from("opening_balances").select("amount_paise, signed_off_at").eq("society_id", society.id)
      : Promise.resolve({ data: null }),
    supabase.from("tickets").select("id", { count: "exact", head: true }).eq("society_id", society.id).in("status", ["open", "assigned", "in_progress"]),
    supabase.from("tickets").select("id", { count: "exact", head: true }).eq("society_id", society.id).in("status", ["open", "assigned", "in_progress"]).lt("sla_due_at", nowIso),
  ]);

  const inviteUrl = absoluteUrl(`/join/${soc?.invite_code}`);
  const qrSvg = await QRCode.toString(inviteUrl, { type: "svg", margin: 1, width: 192 });
  const unsigned = (balances ?? []).filter((b) => !b.signed_off_at);
  const unsignedTotal = unsigned.reduce((sum, b) => sum + Number(b.amount_paise), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Committee</h1>
        <p className="text-sm text-muted-foreground">{society.name}</p>
      </div>
      <CommitteeTabs />

      <Link href="/complaints" className="flex items-center justify-between gap-4 rounded-xl border bg-card p-5 hover:bg-accent transition-colors">
        <div>
          <h2 className="text-base font-semibold">Complaints</h2>
          <p className="text-sm text-muted-foreground">{openCount ?? 0} open{overdueCount ? "" : ", none overdue"}</p>
        </div>
        {!!overdueCount && (
          <span className="rounded-full bg-destructive/10 px-3 py-1.5 text-sm font-semibold text-destructive">{overdueCount} overdue</span>
        )}
      </Link>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">Join requests</h2>
        {(pending ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No one is waiting. Share the invite below to bring residents in.</p>
        ) : (
          <ul className="mt-3 divide-y">
            {((pending ?? []) as unknown as Pending[]).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{p.profile?.full_name ?? "Unknown"}</p>
                  <p className="text-sm text-muted-foreground">
                    {p.unit ? flatLabel(p.unit) : "No flat"} · {p.relation}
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
      </section>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">Invite residents</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share this link in your society&apos;s WhatsApp group, or print the poster for the lobby.
        </p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="w-48 shrink-0 rounded-lg bg-white p-2" dangerouslySetInnerHTML={{ __html: qrSvg }} aria-label="QR code for the invite link" role="img" />
          <div className="min-w-0 space-y-3">
            <p className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">{inviteUrl}</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={inviteUrl} />
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Join ${society.name} on Aangan: ${inviteUrl}`)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center rounded-lg border px-3 text-sm font-medium hover:bg-accent transition-colors"
              >
                Share on WhatsApp
              </a>
              <Link href="/committee/poster" className="inline-flex h-10 items-center rounded-lg border px-3 text-sm font-medium hover:bg-accent transition-colors">
                Lobby poster
              </Link>
            </div>
            {can("society.manage") && (
              <form action={regenerateInvite}>
                <button type="submit" className="text-sm text-muted-foreground underline">Make a new link (the old one stops working)</button>
              </form>
            )}
          </div>
        </div>
      </section>

      {can("billing.manage") && (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">Opening balances</h2>
          {unsigned.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {(balances ?? []).length ? "All opening balances are signed off and locked." : "No opening balances yet. Import them with the flat list."}
            </p>
          ) : (
            <form action={signOffBalances} className="mt-2 space-y-3">
              <p className="text-sm">
                {unsigned.length} flats, net {formatRupees(unsignedTotal)} {unsignedTotal >= 0 ? "due" : "in advance"}. Check them against your
                records, then sign off. After that they&apos;re locked.
              </p>
              <SubmitButton>Sign off opening balances</SubmitButton>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
