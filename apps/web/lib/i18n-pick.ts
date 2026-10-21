import { effectiveLocale, isLocale, READY_LOCALES, type Locale } from "./i18n";

/** Name of the cookie that holds a visitor's language choice before they sign in (a preference only, no personal data). */
export const LANG_COOKIE = "aangan-lang";

/**
 * Which language to show someone whose profile isn't known yet: their saved choice (cookie) if its catalog exists,
 * otherwise the first language in their browser's Accept-Language list that we have (by quality, then order), otherwise English.
 */
export function pickPublicLocale(cookieValue: string | undefined | null, acceptLanguage: string | undefined | null): Locale {
  if (isLocale(cookieValue) && READY_LOCALES.includes(cookieValue)) return cookieValue;
  const ranked = (acceptLanguage ?? "")
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = Number(params.map((p) => p.trim()).find((p) => p.startsWith("q="))?.slice(2) ?? 1);
      return { lang: tag.trim().toLowerCase().split("-")[0] ?? "", q: Number.isNaN(q) ? 0 : q, index };
    })
    .filter((x) => x.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const { lang } of ranked) if (isLocale(lang) && READY_LOCALES.includes(lang)) return effectiveLocale(lang);
  return "en";
}
