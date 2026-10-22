"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@aangan/ui";

const TABS = [
  { href: "/committee", label: "Overview" },
  { href: "/committee/members", label: "Members" },
  { href: "/committee/flats", label: "Flats" },
  { href: "/committee/staff", label: "Staff" },
  { href: "/committee/vendors", label: "Vendors" },
  { href: "/committee/billing", label: "Billing" },
  { href: "/committee/payments", label: "Payments" },
  { href: "/committee/dues", label: "Collections" },
  { href: "/committee/expenses", label: "Expenses" },
  { href: "/committee/activity", label: "Activity" },
];

export function CommitteeTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Committee" className="-mx-1 flex gap-1 overflow-x-auto lg:hidden">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={pathname === t.href ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
            pathname === t.href ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-accent",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
