"use server";

import { cookies } from "next/headers";
import { LANG_COOKIE } from "@/lib/i18n-pick";
import { isLocale, READY_LOCALES } from "@/lib/i18n";

/** Remember the visitor's language in a plain preference cookie (no personal data). The page re-renders after the action. */
export async function setPublicLanguage(formData: FormData) {
  const lang = formData.get("lang");
  if (!isLocale(lang) || !READY_LOCALES.includes(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { httpOnly: false, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
}
