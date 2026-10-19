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

// Google's "-latest" aliases follow the current model, so a retired version (gemini-2.5-flash stopped
// working for new keys) can't break the app. Names checked against the live model list on 2026-10-20.
export const DEFAULT_MODEL = "gemini-flash-latest";

/** Tried in order when DEFAULT_MODEL fails or times out. */
export const FALLBACK_MODELS = ["gemini-flash-lite-latest", "gemini-3.5-flash", "gemini-3.1-flash-lite"] as const;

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
