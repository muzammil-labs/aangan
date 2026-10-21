"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenCheck,
  CalendarDays,
  Building2,
  CreditCard,
  Home,
  Inbox,
  IndianRupee,
  LayoutDashboard,
  Megaphone,
  Receipt,
  Settings,
  UserCog,
  Users,
  Vote,
  Wallet,
  Wrench,
  Eye,
  FolderOpen,
  History,
  Siren,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { Logo } from "@/components/app/logo";

type Item = { href: string; label: string; icon: LucideIcon; count?: number; exact?: boolean };

export type SidebarProps = {
  society: { name: string; flat: string | null; role: string } | null;
  unread: number;
  committee: null | { paymentsWaiting: number; joinRequests: number };
  admin: boolean;
};

function isActive(pathname: string, item: Item) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavGroup({ title, items, pathname }: { title?: string; items: Item[]; pathname: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-1">
      {title && <p className="px-3 pb-1 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{title}</p>}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                  active ? "bg-brand-soft text-brand-strong" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-brand" : "text-muted-foreground group-hover:text-foreground")} aria-hidden="true" />
                <span className="flex-1 truncate">{item.label}</span>
                {!!item.count && (
                  <span className="min-w-5 rounded-full bg-marigold px-1.5 text-center text-[11px] font-semibold leading-5 text-stone-900">
                    {item.count > 99 ? "99+" : item.count}
                    <span className="sr-only"> {t("shell.waiting")}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Desktop sidebar: society context, then navigation grouped by who it's for. */
export function AppSidebar({ society, unread, committee, admin }: SidebarProps) {
  const pathname = usePathname();
  const { t } = useI18n();
  const resident: Item[] = [
    { href: "/complaints", label: t("nav.complaints"), icon: Wrench },
    { href: "/dues", label: t("nav.duesReceipts"), icon: IndianRupee },
    { href: "/transparency", label: t("nav.transparency"), icon: Eye },
    { href: "/notices", label: t("nav.notices"), icon: Megaphone },
    { href: "/polls", label: t("nav.polls"), icon: Vote },
    { href: "/documents", label: t("nav.documents"), icon: FolderOpen },
    { href: "/amenities", label: t("nav.amenities"), icon: CalendarDays },
    { href: "/inbox", label: t("nav.inbox"), icon: Inbox, count: unread },
    { href: "/emergency", label: t("nav.emergency"), icon: Siren },
  ];
  const committeeItems: Item[] = committee
    ? [
        { href: "/committee", label: t("nav.overview"), icon: LayoutDashboard, exact: true },
        { href: "/committee/payments", label: t("nav.payments"), icon: CreditCard, count: committee.paymentsWaiting },
        { href: "/committee/dues", label: t("nav.collections"), icon: BookOpenCheck },
        { href: "/committee/expenses", label: t("nav.expenses"), icon: Wallet },
        { href: "/committee/billing", label: t("nav.billing"), icon: Receipt },
        { href: "/committee/members", label: t("nav.members"), icon: Users, count: committee.joinRequests },
        { href: "/committee/flats", label: t("nav.flats"), icon: Building2 },
        { href: "/committee/staff", label: t("nav.staff"), icon: UserCog },
        { href: "/committee/vendors", label: t("nav.vendors"), icon: Truck },
        { href: "/committee/activity", label: t("nav.activity"), icon: History },
      ]
    : [];

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center border-b px-5">
        <Link href="/home" aria-label={t("shell.home")} className="rounded-lg">
          <Logo />
        </Link>
      </div>

      {society && (
        <div className="border-b px-5 py-4">
          <p className="truncate text-sm font-semibold">{society.name}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {society.flat ? `${t("shell.flat", { flat: society.flat })} · ` : ""}
            {society.role}
          </p>
        </div>
      )}

      <nav aria-label={t("nav.main")} className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <NavGroup items={[{ href: "/home", label: t("nav.home"), icon: Home }]} pathname={pathname} />
        <NavGroup title={t("nav.groupMyFlat")} items={resident} pathname={pathname} />
        {committee && <NavGroup title={t("nav.groupCommittee")} items={committeeItems} pathname={pathname} />}
        {admin && <NavGroup title={t("nav.groupPlatform")} items={[{ href: "/admin", label: t("nav.admin"), icon: Settings }]} pathname={pathname} />}
      </nav>

      <div className="border-t px-5 py-4 text-xs text-muted-foreground">
        {t("shell.moneyNote")}
      </div>
    </div>
  );
}
