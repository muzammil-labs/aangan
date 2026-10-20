// Document categories and limits. Keys match the check constraint in migration 0009.
export const DOCUMENT_CATEGORIES = [
  { key: "bylaws", label: "Bylaws and rules" },
  { key: "minutes", label: "Meeting minutes" },
  { key: "audit", label: "Audit reports" },
  { key: "finance", label: "Budgets and accounts" },
  { key: "notice", label: "Circulars" },
  { key: "other", label: "Other" },
] as const;

export const DOCUMENT_KEYS: readonly string[] = DOCUMENT_CATEGORIES.map((c) => c.key);

export const documentLabel = (key: string) => DOCUMENT_CATEGORIES.find((c) => c.key === key)?.label ?? "Other";

/** Upload ceiling. Stays under Netlify's ~6 MB request limit; the database allows up to 10 MB. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
