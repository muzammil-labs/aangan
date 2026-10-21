import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, Input, Label, NativeSelect } from "@aangan/ui";
import { getProfile, requireUser } from "@/lib/auth";
import { createProfile } from "./actions";
import { AuthShell } from "@/components/app/auth-shell";
import { RichText } from "@/components/app/rich-text";
import { createT } from "@/lib/i18n";
import { getPublicLocale } from "@/lib/i18n-public";

// (the welcome form is also where a pending invite continues after sign-up)

export async function generateMetadata(): Promise<Metadata> {
  return { title: createT(await getPublicLocale())("welcome.meta") };
}
export const dynamic = "force-dynamic";

const ERRORS = { name: "welcome.errName", consent: "welcome.errConsent", save: "welcome.errSave" } as const;

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { user } = await requireUser();
  if (await getProfile(user.id)) redirect("/home");
  const { error, next } = await searchParams;
  const locale = await getPublicLocale();
  const t = createT(locale);
  const suggested = (user.user_metadata?.full_name as string | undefined) ?? "";

  return (
    <AuthShell>
      <form action={createProfile} className="space-y-5">
        <input type="hidden" name="next" value={next ?? ""} />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("welcome.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("welcome.intro")}</p>
        </div>
        {error && error in ERRORS && (
          <Alert variant="error">
            {t(ERRORS[error as keyof typeof ERRORS])}
          </Alert>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="full_name">
            {t("welcome.fullName")}
          </Label>
          <Input id="full_name" name="full_name" autoComplete="name" required maxLength={120} defaultValue={suggested} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lang">
            {t("welcome.language")}
          </Label>
          <NativeSelect id="lang" name="lang" defaultValue={locale}>
            <option value="en" lang="en">{t("language.names.en")}</option>
            <option value="te" lang="te">{t("language.names.te")}</option>
          </NativeSelect>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" />
          <span>
            <RichText
              text={t("welcome.consent")}
              parts={{ privacy: <Link href="/privacy" className="underline">{t("welcome.privacyLink")}</Link> }}
            />
          </span>
        </label>
        <SubmitButton className="w-full">
          {t("welcome.next")}
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
