import Link from "next/link";
import { ACTION_KINDS } from "@/lib/inbox";
import { ViewTransition } from "react";
import { Bell, Plus, Siren } from "lucide-react";
import { redirect } from "next/navigation";
import { flatLabel } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { AppSidebar } from "@/components/app/app-sidebar";
import { BottomNav } from "@/components/app/bottom-nav";
import { Logo } from "@/components/app/logo";
import { StripAuthParams } from "@/components/app/strip-auth-params";
import { UserMenu } from "@/components/app/user-menu";
import { getMemberships, getProfile, isCommittee, isPlatformAdmin, requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/committee";
import { I18nProvider } from "@/components/app/i18n-provider";
import { createT, dirOf, effectiveLocale } from "@/lib/i18n";

// Signed-in pages depend on the session cookie, so they are always rendered per request.
export const dynamic = "force-dynamic";

// The most senior role is the one shown next to the person's name.
const ROLE_ORDER = ["president", "secretary", "treasurer", "committee_member", "facility_manager", "resident"];

const countOf = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) redirect("/welcome");
  const locale = effectiveLocale(profile.preferred_lang);
  const t = createT(locale);
  const memberships = await getMemberships(user.id);
  const active = memberships.find((m) => m.status === "active" && m.society);
  const societyId = active?.society?.id;
  const inSociety = memberships.filter((m) => m.status === "active" && m.society?.id === societyId);
  const roles = inSociety.flatMap((m) => m.roles.map((r) => r.role));
  const topRole = ROLE_ORDER.find((r) => roles.includes(r));
  const roleLabel = topRole ? (ROLE_LABELS[topRole] ?? "Resident") : "Member";
  const flatUnit = inSociety.find((m) => m.unit)?.unit ?? null;
  const committee = isCommittee(memberships);

  const [unread, paymentsWaiting, joinRequests] = await Promise.all([
    // The badge counts only what needs the person; the rest waits quietly in the inbox.
    countOf(supabase.from("inbox_items").select("id", { count: "exact", head: true }).is("read_at", null).in("kind", [...ACTION_KINDS])),
    committee && societyId
      ? countOf(supabase.from("utr_submissions").select("id", { count: "exact", head: true }).eq("society_id", societyId).eq("status", "submitted"))
      : 0,
    committee && societyId
      ? countOf(supabase.from("memberships").select("id", { count: "exact", head: true }).eq("society_id", societyId).eq("status", "pending"))
      : 0,
  ]);

  const society = active?.society ? { name: active.society.name, flat: flatUnit ? flatLabel(flatUnit) : null, role: roleLabel } : null;

  return (
    <I18nProvider locale={locale}>
    <div lang={locale} dir={dirOf(locale)} className="min-h-screen overflow-x-clip bg-background lg:grid lg:grid-cols-[260px_minmax(0,1fr)] print:block">
      <StripAuthParams />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground"
      >
        {t("shell.skip")}
      </a>

      <aside className="sticky top-0 hidden h-screen border-e bg-card lg:block print:hidden">
        <AppSidebar
          society={society}
          unread={unread}
          committee={committee ? { paymentsWaiting, joinRequests } : null}
          admin={isPlatformAdmin(user.email)}
        />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/80 print:hidden">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <Link href="/home" aria-label={t("shell.home")} className="rounded-lg lg:hidden">
              <Logo size="sm" />
            </Link>
            {society && (
              <p className="min-w-0 truncate text-sm text-muted-foreground max-lg:hidden">
                <span className="font-medium text-foreground">{society.name}</span>
                {society.flat ? ` · ${t("shell.flat", { flat: society.flat })}` : ""}
              </p>
            )}
            <div className="ms-auto flex items-center gap-1 sm:gap-2">
              {society && (
                <Link href="/complaints/new" className={cn(buttonVariants({ size: "sm" }), "gap-1.5 max-sm:hidden")}>
                  <Plus className="size-4" aria-hidden="true" /> {t("shell.reportProblem")}
                </Link>
              )}
              <Link
                href="/emergency"
                aria-label={t("shell.emergency")}
                className="inline-flex size-11 items-center justify-center rounded-lg text-destructive transition-colors hover:bg-destructive/10"
              >
                <Siren className="size-5" aria-hidden="true" />
              </Link>
              <Link
                href="/inbox"
                aria-label={unread ? t("shell.inboxUnread", { count: unread }) : t("shell.inbox")}
                className="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Bell className="size-5" aria-hidden="true" />
                {!!unread && (
                  <span className="absolute end-1.5 top-1.5 min-w-4 rounded-full bg-marigold px-1 text-center text-[10px] font-bold leading-4 text-stone-900">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
              <UserMenu name={profile.full_name} email={user.email ?? null} role={society ? `${roleLabel} · ${society.name}` : roleLabel} />
            </div>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 focus:outline-none sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
          {/* Pages crossfade on navigation; the header and nav stay put (globals.css: .page-fade). */}
          <ViewTransition name="app-page" default="page-fade">{children}</ViewTransition>
        </main>
      </div>

      <BottomNav showCommittee={committee} />
    </div>
    </I18nProvider>
  );
}
