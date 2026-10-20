"use client";

import { createContext, useContext, useMemo } from "react";
import { createT, type Locale, type Translate } from "@/lib/i18n";

const I18nContext = createContext<{ locale: Locale; t: Translate }>({ locale: "en", t: createT("en") });

/** Gives client components the signed-in person's language (set by the app layout). */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: createT(locale) }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
