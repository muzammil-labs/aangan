import Link from "next/link";
import { ViewTransition } from "react";
import { Bell } from "lucide-react";
import { redirect } from "next/navigation";
import { BottomNav, SideNav } from "@/components/app/bottom-nav";
// Signed-in pages depend on the session cookie, so they are always rendered per request.
export const dynamic = "force-dynamic";

import { getMemberships, getProfile, isCommittee, isPlatformAdmin, requireUser } from "@/lib/auth";
import { flatLabel } from "@aangan/core";
import { Logo } from "@/components/app/logo";
import { StripAuthParams } from "@/components/app/strip-auth-params";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) redirect("/welcome");
  const memberships = await getMemberships(user.id);
  const active = memberships.find((m) => m.status === "active" && m.society);
  const { count: unread } = await supabase.from("inbox_items").select("id", { count: "exact", head: true }).is("read_at", null);

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <StripAuthParams />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground">
        Skip to main content
      </a>
      <header className="bg-brand-surface text-on-brand-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <Link href="/home" aria-label="Aangan home" className="inline-flex rounded-lg">
              <Logo tone="reversed" />
            </Link>
            {active?.society && (
              <p className="truncate text-xs text-on-brand-surface/80">
                {active.society.name}
                {active.unit ? ` · ${flatLabel(active.unit)}` : ""}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1">
          <Link href="/inbox" aria-label={unread ? `Inbox, ${unread} unread` : "Inbox"} className="relative inline-flex size-11 items-center justify-center rounded-lg hover:bg-on-brand-surface/10">
            <Bell className="size-5" aria-hidden="true" />
            {!!unread && (
              <span className="absolute end-0.5 top-0.5 min-w-5 rounded-full bg-marigold px-1 text-center text-xs font-semibold text-stone-900">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
          <form action="/auth/signout" method="post">
            <button type="submit" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-on-brand-surface/10">
              Log out
            </button>
          </form>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-5xl gap-8 px-4 py-6 sm:px-6">
        <aside className="w-48 shrink-0 max-md:hidden">
          <SideNav showCommittee={isCommittee(memberships)} showAdmin={isPlatformAdmin(user.email)} />
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {/* Pages crossfade on navigation; the header and nav stay put (globals.css: .page-fade). */}
          <ViewTransition name="app-page" default="page-fade">{children}</ViewTransition>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
