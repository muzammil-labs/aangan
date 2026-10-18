import { GoogleGenAI } from "@google/genai";

// Shared Gemini client and model ladder. Server-only: never import this from a client component.

let client: GoogleGenAI | null = null;

/** Lazily creates the shared Gemini client. Throws when GEMINI_API_KEY is missing. */
export function getGemini(): GoogleGenAI {
  if (!client) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not set");
    }
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return client;
}

export const DEFAULT_MODEL = "gemini-2.5-flash";

/** Tried in order when DEFAULT_MODEL fails or times out. */
export const FALLBACK_MODELS = [
  "gemini-2.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-3.5-flash",
] as const;

/** Rejects with a labelled error if `promise` hasn't settled within `ms`. */
export async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timeoutId!);
  }
}
