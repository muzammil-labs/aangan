import Link from "next/link";
import { cn } from "@aangan/ui";

/** Notices and Polls are two views of the same "what's happening in the society" area. */
export function CommunityTabs({ current }: { current: "notices" | "polls" }) {
  const tabs = [
    { key: "notices", href: "/notices", label: "Notices" },
    { key: "polls", href: "/polls", label: "Polls" },
  ] as const;
  return (
    <nav aria-label="Notices and polls" className="inline-flex rounded-lg bg-muted p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "page" : undefined}
          className={cn(
            "inline-flex min-h-9 items-center rounded-md px-4 text-sm font-medium transition-colors",
            t.key === current ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
