import { createT, type Locale } from "@/lib/i18n";
import { cn } from "@aangan/ui";
import { setPublicLanguage } from "./language-switch-action";

const OPTIONS: { locale: Locale; label: string }[] = [
  { locale: "en", label: "English" },
  { locale: "te", label: "తెలుగు" },
];

/** "English | తెలుగు" for screens shown before sign-in. Each button is 44px tall, labelled in its own language. */
export function LanguageSwitch({ locale }: { locale: Locale }) {
  const t = createT(locale);
  return (
    <form action={setPublicLanguage} role="group" aria-label={t("language.label")} className="inline-flex items-center rounded-lg border bg-card text-sm">
      {OPTIONS.map(({ locale: l, label }, i) => (
        <button
          key={l}
          type="submit"
          name="lang"
          value={l}
          lang={l}
          aria-pressed={l === locale}
          className={cn(
            "min-h-11 min-w-11 px-3 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            i === 0 ? "rounded-l-lg" : "rounded-r-lg border-l",
            l === locale ? "bg-brand-surface text-on-brand-surface" : "text-muted-foreground hover:bg-muted",
          )}
        >
          {label}
        </button>
      ))}
    </form>
  );
}
