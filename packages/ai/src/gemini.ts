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

/**
 * The models every AI feature calls (photo, bill, payment screenshot, voice, triage, helpdesk, notices), through the
 * hedged reader in hedge.ts: the first is asked right away and the second takes over if it fails or is slow. Names checked
 * against the live model list on 2026-10-20; "-latest" aliases follow the current model, so a retired version
 * (gemini-2.5-flash stopped working for new keys) can't break the app.
 * Measured on 2026-10-20 with 14 society photos (including 4 that show no problem): both scored 14/14 with a median of
 * 1.4-1.9 s, while the full flash model took from 4 s to over 2 minutes. They are separate models, so each has its own
 * quota and an outage of one doesn't take out the other. The AI live check (Actions → "AI live check") re-tests them.
 */
export const PHOTO_MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest"] as const;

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
