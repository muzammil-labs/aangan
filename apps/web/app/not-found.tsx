import Link from "next/link";
import { buttonVariants, cn } from "@aangan/ui";
import { Logo } from "@/components/app/logo";
import { createT } from "@/lib/i18n";

// Both languages stacked: it must render with no session, database or provider.
const en = createT("en");
const te = createT("te");

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-16 text-center">
      <Link href="/" aria-label={`${en("shell.home")} / ${te("shell.home")}`} className="rounded-lg">
        <Logo size="lg" />
      </Link>
      <p className="mt-10 text-sm font-semibold text-brand">
        <span lang="en">{en("errors.code404")}</span> · <span lang="te">{te("errors.code404")}</span>
      </p>
      <div lang="en" className="mt-2">
        <h1 className="text-3xl font-semibold tracking-tight">{en("errors.notFoundTitle")}</h1>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">{en("errors.notFoundBody")}</p>
      </div>
      <div lang="te" className="mt-6">
        <h2 className="text-2xl font-semibold tracking-tight">{te("errors.notFoundTitle")}</h2>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">{te("errors.notFoundBody")}</p>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/home" className={cn(buttonVariants(), "h-auto min-h-11 flex-col py-2")}>
          <span lang="en">{en("errors.goHome")}</span>
          <span lang="te">{te("errors.goHome")}</span>
        </Link>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-11 flex-col bg-card py-2")}>
          <span lang="en">{en("errors.homePage")}</span>
          <span lang="te">{te("errors.homePage")}</span>
        </Link>
      </div>
    </main>
  );
}
