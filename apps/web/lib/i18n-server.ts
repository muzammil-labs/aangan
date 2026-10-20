import { cache } from "react";
import { getProfile, requireUser } from "@/lib/auth";
import { createT, effectiveLocale, type Locale, type Translate } from "@/lib/i18n";

/** The signed-in person's language (from their profile), cached per request. Signed-in pages only. */
export const getLocale = cache(async (): Promise<Locale> => {
  const { user } = await requireUser();
  const profile = await getProfile(user.id);
  return effectiveLocale(profile?.preferred_lang);
});

/** A translate function for the signed-in person's language. */
export async function getT(): Promise<Translate> {
  return createT(await getLocale());
}
