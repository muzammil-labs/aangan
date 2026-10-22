import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { Bell } from "lucide-react";
import { cn } from "@aangan/ui";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { inboxText, type InboxMsg } from "@/lib/inbox-text";
import { requireUser } from "@/lib/auth";
import { intlTag } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { markAllRead } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.inbox") };
}

export default async function InboxPage() {
  const { supabase } = await requireUser();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const { data } = await supabase.from("inbox_items").select("id, kind, title, body, link, read_at, created_at, msg").order("created_at", { ascending: false }).limit(50);
  const items = data ?? [];
  const unread = items.filter((i) => !i.read_at).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("nav.inbox")}
        description={unread ? t("inbox.unread", { count: unread }) : t("inbox.caughtUp")}
        actions={
          unread > 0 && (
            <form action={markAllRead}>
              <SubmitButton variant="outline">{t("inbox.markAllRead")}</SubmitButton>
            </form>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title={t("inbox.emptyTitle")} body={t("inbox.emptyBody")} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {items.map((i) => {
            const text = inboxText({ title: i.title as string, body: i.body as string | null, msg: i.msg as InboxMsg }, t, locale);
            return (
            <li key={i.id as string}>
              <Link href={(i.link as string) ?? "/home"} className={cn("block p-4 hover:bg-accent", !i.read_at && "bg-brand-soft/60")}>
                <p className={cn("text-sm", !i.read_at && "font-semibold")}>{text.title}</p>
                {text.body && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{text.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{new Date(i.created_at as string).toLocaleString(intlTag(locale), { dateStyle: "medium", timeStyle: "short" })}</p>
              </Link>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
