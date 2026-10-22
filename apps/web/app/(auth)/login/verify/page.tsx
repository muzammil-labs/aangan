import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { Alert, Input, Label } from "@aangan/ui";
import { AuthShell } from "@/components/app/auth-shell";
import { verifyEmailCode } from "../actions";
import { createT } from "@/lib/i18n";
import { getPublicLocale } from "@/lib/i18n-public";

export async function generateMetadata(): Promise<Metadata> {
  return { title: createT(await getPublicLocale())("auth.metaVerify") };
}

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = createT(await getPublicLocale());
  return (
    <AuthShell>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("auth.verifyTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("auth.verifyIntro")}
        </p>
        {error && (
          <Alert variant="error" className="mt-4">
            {t("auth.errCode")}
          </Alert>
        )}
        <form action={verifyEmailCode} className="mt-6 space-y-3">
          <Label htmlFor="code">
            {t("auth.code")}
          </Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,12}"
            required className="text-center text-lg tracking-[0.3em]"
          />
          <SubmitButton className="w-full">
            {t("auth.logIn")}
          </SubmitButton>
        </form>
        <p className="mt-6 text-sm">
          <Link href="/login" className="text-primary underline">
            {t("auth.otherEmail")}
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
