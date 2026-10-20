export type DocumentMime = "application/pdf" | "image/jpeg" | "image/png";

/** Decides what a file really is from its first bytes, ignoring the name and the type the browser claimed. Null if not allowed. */
export function sniffDocument(bytes: Uint8Array): DocumentMime | null {
  const starts = (sig: number[]) => bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  return null;
}

export const DOCUMENT_EXTENSION: Record<DocumentMime, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
