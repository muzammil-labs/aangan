"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, IndianRupee, Megaphone, Settings, Shield, Wrench } from "lucide-react";
import { cn } from "@aangan/ui";

const tabs = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/complaints", label: "Complaints", icon: Wrench },
  { href: "/dues", label: "Dues", icon: IndianRupee },
  { href: "/notices", label: "Notices", icon: Megaphone },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SideNav({ showCommittee, showAdmin }: { showCommittee: boolean; showAdmin: boolean }) {
  const pathname = usePathname();
  const items = [
    ...tabs,
    ...(showCommittee ? [{ href: "/committee", label: "Committee", icon: Shield }] : []),
    ...(showAdmin ? [{ href: "/admin", label: "Admin", icon: Settings }] : []),
  ];
  return (
    <nav aria-label="Main" className="hidden md:block">
      <ul className="space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                  active ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
