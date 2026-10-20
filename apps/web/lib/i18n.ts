import { en, type Messages } from "../messages/en";
import { te } from "../messages/te";

// Translation core: pure, so it works in server and client components and in unit tests.

export const LOCALES = ["en", "te", "hi", "ur"] as const;
export type Locale = (typeof LOCALES)[number];

type DeepPartial<T> = { [K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]> };
/** A partial copy of the English catalog; missing keys fall back to English. */
export type Catalog = DeepPartial<Messages>;

/** Languages with a catalog. Hindi and Urdu are accepted as preferences but show English until theirs exist. */
const CATALOGS: Partial<Record<Locale, Catalog>> = { te };
export const READY_LOCALES: readonly Locale[] = ["en", "te"];

/** Dotted keys of the catalog, e.g. "nav.home". */
type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<Messages>;

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** The language actually shown: the person's choice if its catalog exists, otherwise English. */
export function effectiveLocale(preferred: unknown): Locale {
  return isLocale(preferred) && READY_LOCALES.includes(preferred) ? preferred : "en";
}

export const dirOf = (locale: Locale): "rtl" | "ltr" => (locale === "ur" ? "rtl" : "ltr");

/** BCP 47 tag for dates and numbers, e.g. "te-IN". */
export const intlTag = (locale: Locale) => `${locale}-IN`;

function lookup(tree: unknown, key: string): string | undefined {
  let node = tree;
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** A translate function for one locale: its string, else English, else the key itself; `{name}` is filled from vars. */
export function createT(locale: Locale): Translate {
  const catalog = CATALOGS[locale];
  return (key, vars) => {
    const text = (catalog && lookup(catalog, key)) ?? lookup(en, key) ?? key;
    return vars ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : text;
  };
}
