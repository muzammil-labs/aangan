"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";

const TABS = [
  { href: "/committee", label: "nav.overview" },
  { href: "/committee/members", label: "nav.members" },
  { href: "/committee/flats", label: "nav.flats" },
  { href: "/committee/staff", label: "nav.staff" },
  { href: "/committee/vendors", label: "nav.vendors" },
  { href: "/committee/billing", label: "nav.billing" },
  { href: "/committee/payments", label: "nav.payments" },
  { href: "/committee/dues", label: "nav.collections" },
  { href: "/committee/expenses", label: "nav.expenses" },
  { href: "/committee/activity", label: "nav.activity" },
] as const;

export function CommitteeTabs() {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.committee")} className="-mx-1 flex gap-1 overflow-x-auto lg:hidden">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={pathname === tab.href ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
            pathname === tab.href ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-accent",
          )}
        >
          {t(tab.label)}
        </Link>
      ))}
    </nav>
  );
}
