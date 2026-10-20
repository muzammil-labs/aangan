import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { Bell } from "lucide-react";
import { cn } from "@aangan/ui";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { requireUser } from "@/lib/auth";
import { markAllRead } from "./actions";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("inbox_items").select("id, kind, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(50);
  const items = data ?? [];
  const unread = items.filter((i) => !i.read_at).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inbox"
        description={unread ? `${unread} unread` : "You're all caught up"}
        actions={
          unread > 0 && (
            <form action={markAllRead}>
              <SubmitButton variant="outline">Mark all read</SubmitButton>
            </form>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title="Nothing yet" body="Updates on your complaints and notices from your committee will appear here." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {items.map((i) => (
            <li key={i.id as string}>
              <Link href={(i.link as string) ?? "/home"} className={cn("block p-4 hover:bg-accent", !i.read_at && "bg-brand-soft/60")}>
                <p className={cn("text-sm", !i.read_at && "font-semibold")}>{i.title as string}</p>
                {i.body && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{i.body as string}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{new Date(i.created_at as string).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
