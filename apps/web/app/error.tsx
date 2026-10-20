"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonVariants, cn } from "@aangan/ui";
import { Logo } from "@/components/app/logo";

/** Shown when something fails while a page is being built. The page itself never shows technical detail. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-16 text-center">
      <Link href="/" aria-label="Aangan home" className="rounded-lg">
        <Logo size="lg" />
      </Link>
      <h1 className="mt-10 text-3xl font-semibold tracking-tight">Something went wrong on our side</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        Nothing you did caused this, and your data is safe. Try again, and if it keeps happening, tell your committee.
      </p>
      {error.digest && <p className="mt-2 text-xs text-muted-foreground">Reference: {error.digest}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href="/home" className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>Go to your home</Link>
      </div>
    </main>
  );
}
