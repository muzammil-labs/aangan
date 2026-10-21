import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { Alert, Input, Label } from "@aangan/ui";
import { SetupNeeded } from "@/components/app/setup-needed";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { sendEmailCode, signInWithGoogle } from "./actions";
import { AuthShell } from "@/components/app/auth-shell";
import { RichText } from "@/components/app/rich-text";
import { createT } from "@/lib/i18n";
import { getPublicLocale } from "@/lib/i18n-public";

export async function generateMetadata(): Promise<Metadata> {
  return { title: createT(await getPublicLocale())("auth.metaLogin") };
}

const ERRORS = {
  google: "auth.errGoogle",
  email: "auth.errEmail",
  send: "auth.errSend",
  rate: "auth.errRate",
  expired: "auth.errExpired",
  link: "auth.errLink",
} as const;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = createT(await getPublicLocale());
  const message = error && error in ERRORS ? t(ERRORS[error as keyof typeof ERRORS]) : undefined;

  return (
    <AuthShell>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("auth.loginTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("auth.loginIntro")}</p>

        {!isSupabaseConfigured() ? (
          <div className="mt-6">
            <SetupNeeded />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {message && (
              <Alert variant="error">
                {message}
              </Alert>
            )}

            <form action={signInWithGoogle}>
              <SubmitButton variant="outline" className="w-full">
                {t("auth.google")}
              </SubmitButton>
            </form>

            <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              {t("auth.or")}
              <span className="h-px flex-1 bg-border" />
            </div>

            <form action={sendEmailCode} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="email">
                  {t("auth.email")}
                </Label>
                <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="you@example.com" />
              </div>
              <SubmitButton className="w-full">
                {t("auth.emailCode")}
              </SubmitButton>
            </form>

            <p className="text-xs text-muted-foreground">
              <RichText
                text={t("auth.agree")}
                parts={{
                  terms: <Link href="/terms" className="underline">{t("auth.terms")}</Link>,
                  privacy: <Link href="/privacy" className="underline">{t("auth.privacy")}</Link>,
                }}
              />
            </p>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
