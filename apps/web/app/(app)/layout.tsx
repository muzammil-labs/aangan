import Link from "next/link";
import { redirect } from "next/navigation";
import { BottomNav, SideNav } from "@/components/app/bottom-nav";
// Signed-in pages depend on the session cookie, so they are always rendered per request.
export const dynamic = "force-dynamic";

import { getMemberships, getProfile, isCommittee, isPlatformAdmin, requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) redirect("/welcome");
  const memberships = await getMemberships(user.id);
  const active = memberships.find((m) => m.status === "active" && m.society);

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="bg-brand-surface text-on-brand-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <Link href="/home" className="text-lg font-semibold tracking-tight">
              Aangan
            </Link>
            {active?.society && (
              <p className="truncate text-xs text-on-brand-surface/80">
                {active.society.name}
                {active.unit ? ` · ${active.unit.block?.name ?? ""}-${active.unit.number}` : ""}
              </p>
            )}
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-on-brand-surface/10">
              Log out
            </button>
          </form>
        </div>
      </header>
      <div className="mx-auto flex max-w-5xl gap-8 px-4 py-6 sm:px-6">
        <aside className="w-48 shrink-0 max-md:hidden">
          <SideNav showCommittee={isCommittee(memberships)} showAdmin={isPlatformAdmin(user.email)} />
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}
