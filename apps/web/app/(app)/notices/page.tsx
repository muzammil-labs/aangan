import type { Metadata } from "next";
import { Megaphone, Pin } from "lucide-react";
import { absoluteUrl } from "@aangan/config";
import { Alert } from "@aangan/ui";
import { CommunityTabs } from "@/components/app/community-tabs";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { aiPhotoEnabled } from "@/lib/complaints";
import { dateFormats } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { deleteNotice } from "./actions";
import { NoticeForm } from "./notice-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.notices") };
}

export default async function NoticesPage() {
  const { supabase, user, society, can } = await requireSociety();
  const t = await getT();
  const locale = await getLocale();
  if (!society) return <EmptyState icon={Megaphone} title={t("dues.joinFirstTitle")} body={t("notices.joinFirstBody")} />;
  const manager = can("notices.manage");

  const { data, error } = await supabase
    .from("notices")
    .select("id, title, body, pinned, important, created_at, author:profiles!notices_created_by_fkey(full_name)")
    .eq("society_id", society.id)
    .is("deleted_at", null)
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) console.error("[notices] load failed:", error.message);
  const notices = data ?? [];

  // Record that this person has seen these notices (read receipts for the committee).
  if (notices.length) {
    await supabase.from("notice_reads").upsert(
      notices.map((n) => ({ notice_id: n.id, profile_id: user.id, society_id: society.id })),
      { onConflict: "notice_id,profile_id", ignoreDuplicates: true },
    );
  }
  const readCounts = new Map<string, number>();
  if (manager && notices.length) {
    const { data: reads } = await supabase.from("notice_reads").select("notice_id").in("notice_id", notices.map((n) => n.id));
    for (const r of reads ?? []) readCounts.set(r.notice_id as string, (readCounts.get(r.notice_id as string) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.notices")} description={t("notices.subtitle", { society: society.name })} />
      <CommunityTabs current="notices" />
      {manager && <NoticeForm aiEnabled={aiPhotoEnabled()} />}
      {error ? (
        <Alert variant="error">{t("notices.loadError")}</Alert>
      ) : notices.length === 0 ? (
        <EmptyState icon={Megaphone} title={t("notices.emptyTitle")} body={t("notices.emptyBody")} />
      ) : (
        <ul className="space-y-3">
          {notices.map((n) => {
            const share = `*${society.name}*\n${n.title}\n\n${n.body}\n\n${absoluteUrl("/notices")}`;
            return (
              <li key={n.id as string} id={n.id as string} className="scroll-mt-20 rounded-xl border bg-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-base font-semibold">
                    {n.pinned && (<><Pin className="me-1 inline size-4 text-brand" aria-hidden="true" /><span className="sr-only">{t("notices.pinned")}</span></>)}
                    {n.title as string}
                  </h2>
                  {n.important && <span className="shrink-0 rounded-full bg-marigold-soft px-2 py-0.5 text-xs font-medium text-marigold-strong">{t("notices.important")}</span>}
                </div>
                <p className="mt-2 whitespace-pre-line text-sm">{n.body as string}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                  <span>{(n.author as unknown as { full_name: string } | null)?.full_name ?? t("notices.committeeAuthor")} · {dateFormats(locale).date(n.created_at as string)}</span>
                  {manager && <span>{t("notices.readBy", { count: readCounts.get(n.id as string) ?? 0 })}</span>}
                  <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
                    {t("community.shareWhatsApp")}
                  </a>
                  {manager && (
                    <form action={deleteNotice}>
                      <input type="hidden" name="id" value={n.id as string} />
                      <button type="submit" className="underline">{t("notices.remove")}</button>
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
