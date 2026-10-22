import { cache } from "react";
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, pickPublicLocale } from "@/lib/i18n-pick";
import type { Locale } from "@/lib/i18n";

/**
 * The language for screens shown before sign-in (login, joining, errors): the `aangan-lang` cookie, else the browser's
 * Accept-Language, else English. Needs no database or session. Signed-in screens use getLocale() (the profile) instead.
 */
export const getPublicLocale = cache(async (): Promise<Locale> => {
  const [store, list] = await Promise.all([cookies(), headers()]);
  return pickPublicLocale(store.get(LANG_COOKIE)?.value, list.get("accept-language"));
});
