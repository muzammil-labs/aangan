import type { Metadata } from "next";
import { CheckCircle2, Vote } from "lucide-react";
import { absoluteUrl } from "@aangan/config";
import { flatLabel } from "@aangan/core";
import { CommunityTabs } from "@/components/app/community-tabs";
import { Progress } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { getLocale, getT } from "@/lib/i18n-server";
import { intlTag, type Locale } from "@/lib/i18n";
import { requireSociety } from "@/lib/society";
import { closePoll } from "./actions";
import { PollForm } from "./poll-form";
import { VoteForm } from "./vote-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.polls") };
}

type Poll = { id: string; question: string; details: string | null; options: string[]; closes_at: string; closed_at: string | null; created_at: string };
type Results = { closed: boolean; voted: boolean; flats_total: number; flats_voted: number; counts: number[] | null; quorum_percent: number | null; quorum_met: boolean | null };
type MyUnit = { unit_id: string; unit: { number: string; block: { name: string } | null } };

const dateTime = (locale: Locale, iso: string) => new Date(iso).toLocaleString(intlTag(locale), { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function PollsPage() {
  const { supabase, user, society, can } = await requireSociety();
  const t = await getT();
  const locale = await getLocale();
  if (!society) return <EmptyState icon={Vote} title={t("dues.joinFirstTitle")} body={t("polls.joinFirstBody")} />;
  const manager = can("notices.manage");

  const [{ data: pollRows }, { data: unitRows }] = await Promise.all([
    supabase
      .from("polls")
      .select("id, question, details, options, closes_at, closed_at, created_at")
      .eq("society_id", society.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("memberships")
      .select("unit_id, unit:units(number, block:blocks(name))")
      .eq("profile_id", user.id)
      .eq("society_id", society.id)
      .eq("status", "active")
      .not("unit_id", "is", null),
  ]);
  const polls = (pollRows ?? []) as Poll[];
  const myUnits = (unitRows ?? []) as unknown as MyUnit[];

  const ids = polls.map((p) => p.id);
  const [{ data: voteRows }, results] = await Promise.all([
    ids.length ? supabase.from("poll_votes").select("poll_id, unit_id").in("poll_id", ids) : Promise.resolve({ data: [] }),
    Promise.all(ids.map(async (id) => [id, ((await supabase.rpc("poll_results", { p_poll: id })).data ?? null) as Results | null] as const)),
  ]);
  const voted = new Set((voteRows ?? []).map((v) => `${v.poll_id}:${v.unit_id}`));
  const resultOf = new Map(results);

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.polls")} description={t("polls.subtitle", { society: society.name })} />
      <CommunityTabs current="polls" />
      {manager && <PollForm />}

      {polls.length === 0 ? (
        <EmptyState icon={Vote} title={t("polls.emptyTitle")} body={manager ? t("polls.emptyBodyManager") : t("polls.emptyBodyResident")} />
      ) : (
        <ul className="space-y-4">
          {polls.map((p) => {
            const r = resultOf.get(p.id);
            const closed = r?.closed ?? (p.closed_at !== null || new Date(p.closes_at) <= new Date());
            const todo = closed ? [] : myUnits.filter((u) => !voted.has(`${p.id}:${u.unit_id}`));
            const total = r?.counts?.reduce((a, b) => a + b, 0) ?? 0;
            const turnout = r && r.flats_total ? Math.round((r.flats_voted / r.flats_total) * 100) : 0;
            const share = t("polls.shareText", { society: society.name, question: p.question, url: absoluteUrl("/polls") });
            return (
              <li key={p.id} id={p.id} className="scroll-mt-20 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-base font-semibold">{p.question}</h2>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${closed ? "bg-muted text-muted-foreground" : "bg-brand-soft text-brand-strong"}`}>
                    {closed ? t("polls.closed") : t("polls.open")}
                  </span>
                </div>
                {p.details && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{p.details}</p>}
                <p className="mt-2 text-xs text-muted-foreground">
                  {closed ? t("polls.closedOn", { date: dateTime(locale, p.closed_at ?? p.closes_at) }) : t("polls.closesOn", { date: dateTime(locale, p.closes_at) })}
                  {r ? ` · ${t("polls.flatsVoted", { voted: r.flats_voted, total: r.flats_total })}` : ""}
                </p>
                {r && <div className="mt-2 max-w-xs"><Progress value={turnout} label={t("polls.turnout", { percent: turnout })} /></div>}
                {r?.quorum_percent && (
                  <p className={`mt-2 text-xs font-medium ${r.quorum_met ? "text-brand-strong" : closed ? "text-destructive" : "text-muted-foreground"}`}>
                    {t(r.quorum_met ? "polls.quorumReached" : closed ? "polls.quorumMissed" : "polls.quorumPending", { percent: r.quorum_percent })}
                  </p>
                )}

                {todo.length > 0 && (
                  <div className="mt-5 space-y-6">
                    {todo.map((u) => (
                      <VoteForm key={u.unit_id} pollId={p.id} unitId={u.unit_id} flat={flatLabel(u.unit)} options={p.options} showFlat={myUnits.length > 1} />
                    ))}
                  </div>
                )}

                {r?.counts ? (
                  <div className="mt-5 space-y-3">
                    {!closed && myUnits.length > 0 && todo.length === 0 && (
                      <p className="flex items-center gap-2 text-sm font-medium text-brand-strong">
                        <CheckCircle2 className="size-4" aria-hidden="true" /> {t("polls.yourFlatVoted")}
                      </p>
                    )}
                    <ul className="space-y-3">
                      {p.options.map((o, i) => {
                        const n = r.counts![i] ?? 0;
                        const pct = total ? Math.round((n / total) * 100) : 0;
                        const best = closed && total > 0 && n === Math.max(...r.counts!);
                        return (
                          <li key={i}>
                            <div className="flex items-baseline justify-between gap-3 text-sm">
                              <span className={best ? "font-semibold" : ""}>{o}</span>
                              <span className="shrink-0 tabular-nums text-muted-foreground">{t(n === 1 ? "polls.voteOne" : "polls.voteMany", { count: n })} · {pct}%</span>
                            </div>
                            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${o}: ${pct}%`}>
                              <div className={`h-full rounded-full transition-[width] duration-700 ${best ? "bg-brand" : "bg-brand/50"}`} style={{ width: `${pct}%` }} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  !closed && todo.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{t("polls.resultsAfterVote")}</p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
                    {t("community.shareWhatsApp")}
                  </a>
                  {manager && !closed && (
                    <form action={closePoll}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className="text-muted-foreground underline">{t("polls.closeNow")}</button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
