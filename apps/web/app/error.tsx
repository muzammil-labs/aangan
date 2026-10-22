"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonVariants, cn } from "@aangan/ui";
import { Logo } from "@/components/app/logo";
import { createT } from "@/lib/i18n";
import { reportBrowserError } from "@/lib/report-client";

// Shown to anyone, signed in or not, and when anything may be broken: both languages, no session or provider.
const en = createT("en");
const te = createT("te");

/** Shown when something fails while a page is being built. The page itself never shows technical detail. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    reportBrowserError(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-16 text-center">
      <Link href="/" aria-label={`${en("shell.home")} / ${te("shell.home")}`} className="rounded-lg">
        <Logo size="lg" />
      </Link>
      <h1 className="mt-10 text-3xl font-semibold tracking-tight">
        <span lang="en" className="block">{en("errors.title")}</span>
        <span lang="te" className="mt-2 block text-2xl">{te("errors.title")}</span>
      </h1>
      <div className="mt-3 max-w-md space-y-2 text-muted-foreground">
        <p lang="en">{en("errors.body")}</p>
        <p lang="te">{te("errors.body")}</p>
      </div>
      {error.digest && <p className="mt-2 text-xs text-muted-foreground">{en("errors.reference", { code: error.digest })}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={() => retry()} className="h-auto min-h-11 flex-col py-2">
          <span lang="en">{en("errors.tryAgain")}</span>
          <span lang="te">{te("errors.tryAgain")}</span>
        </Button>
        <Link href="/home" className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-11 flex-col bg-card py-2")}>
          <span lang="en">{en("errors.goHome")}</span>
          <span lang="te">{te("errors.goHome")}</span>
        </Link>
      </div>
    </main>
  );
}
