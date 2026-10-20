import Link from "next/link";
import { buttonVariants, cn } from "@aangan/ui";
import { Logo } from "@/components/app/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-16 text-center">
      <Link href="/" aria-label="Aangan home" className="rounded-lg">
        <Logo size="lg" />
      </Link>
      <p className="mt-10 text-sm font-semibold text-brand">Error 404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">We can&apos;t find that page</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        The link may be old, or the page may be meant for someone else in your society. Head back and try again.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/home" className={cn(buttonVariants())}>Go to your home</Link>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>Aangan home page</Link>
      </div>
    </main>
  );
}
