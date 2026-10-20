import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Cookies" };

// Keep this list in step with the code: lib/supabase/proxy.ts (session, aangan_join) and
// components/app/user-menu.tsx (aangan-theme).
const ITEMS = [
  {
    name: "sb-…-auth-token",
    kind: "Cookie",
    why: "Keeps you logged in. Set when you log in, removed when you log out.",
    lasts: "Until you log out (renewed while you use Aangan)",
  },
  {
    name: "sb-…-auth-token-code-verifier",
    kind: "Cookie",
    why: "Protects the Google sign-in step from being hijacked.",
    lasts: "A few minutes, during sign-in only",
  },
  {
    name: "aangan_join",
    kind: "Cookie",
    why: "Remembers the society invite you opened, so you join it after logging in.",
    lasts: "1 hour",
  },
  {
    name: "aangan-theme",
    kind: "Stored on your device (not sent to us)",
    why: "Remembers whether you chose dark mode.",
    lasts: "Until you clear your browser data",
  },
];

export default function CookiesPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Cookies</h1>
      <p className="mt-4 text-muted-foreground">
        Aangan uses only what it needs to log you in and remember your choices. There are no advertising, tracking or
        analytics cookies, and nothing is shared with advertisers, so there is nothing to opt out of.
      </p>

      <ul className="mt-8 divide-y rounded-xl border bg-card">
        {ITEMS.map((c) => (
          <li key={c.name} className="space-y-1 p-4">
            <p className="font-mono text-xs font-semibold">{c.name}</p>
            <p>{c.why}</p>
            <p className="text-xs text-muted-foreground">
              {c.kind} · {c.lasts}
            </p>
          </li>
        ))}
      </ul>

      <p className="mt-8 text-muted-foreground">
        Blocking these in your browser will stop you staying logged in. More about your data is in the{" "}
        <Link href="/privacy" className="font-medium text-primary underline">
          privacy notice
        </Link>
        .
      </p>
    </main>
  );
}
