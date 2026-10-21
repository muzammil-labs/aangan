import { createT, type Translate } from "./i18n";

// Document categories and limits. Keys match the check constraint in migration 0009.
export const DOCUMENT_CATEGORIES = [
  { key: "bylaws" },
  { key: "minutes" },
  { key: "audit" },
  { key: "finance" },
  { key: "notice" },
  { key: "other" },
] as const;

export const DOCUMENT_KEYS: readonly string[] = DOCUMENT_CATEGORIES.map((c) => c.key);

/** The category's name in the person's language. */
export const documentCategoryLabel = (t: Translate, key: string) =>
  DOCUMENT_KEYS.includes(key) ? t(`documents.cat.${key as (typeof DOCUMENT_CATEGORIES)[number]["key"]}`) : t("documents.cat.other");

/** English name, for the helpdesk's society facts (not a resident screen). */
export const documentLabel = (key: string) => documentCategoryLabel(createT("en"), key);

/** Upload ceiling. Stays under Netlify's ~6 MB request limit; the database allows up to 10 MB. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
