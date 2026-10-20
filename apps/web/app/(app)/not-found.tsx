import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants, cn } from "@aangan/ui";

// Shown inside the signed-in shell (sidebar and top bar stay), e.g. a complaint that isn't yours or a committee page for a resident.
export default function AppNotFound() {
  return (
    <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-16 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
        <SearchX className="size-6" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-xl font-semibold tracking-tight">We can&apos;t find that page</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        The link may be old, or the page may be meant for someone else in your society.
      </p>
      <Link href="/home" className={cn(buttonVariants(), "mt-6")}>Go to your home</Link>
    </div>
  );
}
