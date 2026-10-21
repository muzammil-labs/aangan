import Image from "next/image";
import Link from "next/link";
import { BadgeIndianRupee, Camera, Megaphone } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { PHOTOS, unsplash } from "@/components/marketing/photos";
import { LanguageSwitch } from "@/components/app/language-switch";
import { createT } from "@/lib/i18n";
import { getPublicLocale } from "@/lib/i18n-public";

/** Shared frame for login, code entry and first-time setup: a brand panel on desktop, just the form on phones. */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const locale = await getPublicLocale();
  const t = createT(locale);
  const points = [
    { icon: Camera, title: t("auth.pointPhotoTitle"), body: t("auth.pointPhotoBody") },
    { icon: BadgeIndianRupee, title: t("auth.pointDuesTitle"), body: t("auth.pointDuesBody") },
    { icon: Megaphone, title: t("auth.pointNoticesTitle"), body: t("auth.pointNoticesBody") },
  ];
  return (
    <div lang={locale} className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-brand-surface text-on-brand-surface lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Image src={unsplash(PHOTOS.neighbours, 1400)} alt="" fill priority sizes="45vw" className="object-cover opacity-20 mix-blend-luminosity" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-brand-surface/40 to-brand-surface" aria-hidden="true" />
        <Link href="/" aria-label={t("shell.home")} className="relative inline-flex w-fit rounded-lg">
          <Logo tone="reversed" size="lg" />
        </Link>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">{t("auth.panelTitle")}</h2>
          <p className="mt-3 text-base opacity-80">{t("auth.panelIntro")}</p>
          <ul className="mt-8 space-y-5">
            {points.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm opacity-75">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm opacity-70">{t("auth.panelMoney")}</p>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex justify-end">
            <LanguageSwitch locale={locale} />
          </div>
          <Link href="/" aria-label={t("shell.home")} className="mb-8 inline-flex rounded-lg lg:hidden">
            <Logo size="lg" />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
