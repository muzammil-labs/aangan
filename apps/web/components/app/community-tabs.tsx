import Link from "next/link";
import { cn } from "@aangan/ui";
import { getT } from "@/lib/i18n-server";

/** Notices and Polls are two views of the same "what's happening in the society" area. */
export async function CommunityTabs({ current }: { current: "notices" | "polls" }) {
  const t = await getT();
  const tabs = [
    { key: "notices", href: "/notices", label: t("nav.notices") },
    { key: "polls", href: "/polls", label: t("nav.polls") },
  ] as const;
  return (
    <nav aria-label={t("community.tabsLabel")} className="inline-flex rounded-lg bg-muted p-1">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === current ? "page" : undefined}
          className={cn(
            "inline-flex min-h-9 items-center rounded-md px-4 text-sm font-medium transition-colors",
            tab.key === current ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
