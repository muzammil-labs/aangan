"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, IndianRupee, LayoutDashboard, Megaphone, Wrench } from "lucide-react";
import { cn } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import type { MessageKey } from "@/lib/i18n";

const tabs: { href: string; label: MessageKey; icon: typeof Home }[] = [
  { href: "/home", label: "nav.home", icon: Home },
  { href: "/complaints", label: "nav.complaints", icon: Wrench },
  { href: "/dues", label: "nav.dues", icon: IndianRupee },
  { href: "/notices", label: "nav.notices", icon: Megaphone },
];

/** Phone and tablet navigation. Committee members get a fifth tab for the committee area. */
export function BottomNav({ showCommittee }: { showCommittee: boolean }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const items = showCommittee ? [...tabs, { href: "/committee", label: "nav.committee" as MessageKey, icon: LayoutDashboard }] : tabs;
  return (
    <nav
      aria-label={t("nav.main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden"
    >
      <ul className={cn("mx-auto grid max-w-lg", items.length === 5 ? "grid-cols-5" : "grid-cols-4")}>
        {items.map(({ href, label, icon: Icon }) => {
          // Polls live under the Notices tab on phones.
          const active = pathname === href || pathname.startsWith(`${href}/`) || (href === "/notices" && pathname.startsWith("/polls"));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-[color,scale] duration-200 active:scale-95",
                  active ? "text-brand-strong" : "text-muted-foreground",
                )}
              >
                <span className={cn("inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-300", active ? "bg-brand-soft" : "bg-transparent")}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {t(label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
