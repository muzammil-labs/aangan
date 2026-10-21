import { getGemini, PHOTO_MODELS, withTimeout } from "./gemini";

/**
 * Sends one prompt (with a photo, or text only) to the fast models and returns the first usable, validated answer.
 * The first model is asked right away; the second starts when the first fails (quota, overload) or has been silent
 * for `hedgeMs`. Everything runs inside one time budget, so a serverless function always answers in time.
 * Returns null when no model gives a usable answer; callers then fall back to manual entry. Server-only.
 */
export async function readPhotoHedged<T>(opts: {
  /** Omit for a text-only question. */
  jpegBase64?: string;
  /** A short voice recording to listen to instead of (or beside) a photo. */
  audio?: { base64: string; mimeType: string };
  prompt: string;
  /** Validates the model's raw text; return null to reject it. */
  parse: (raw: string) => T | null;
  /** Used in log lines only. */
  label: string;
  /** Total time allowed across all attempts. Default 8 s (a serverless function has ~10 s). */
  budgetMs?: number;
  /** How long the first model gets alone before the second is started. */
  hedgeMs?: number;
}): Promise<T | null> {
  const { jpegBase64, audio, prompt, parse, label, budgetMs = 8000, hedgeMs = 2500 } = opts;
  const media = [
    ...(jpegBase64 ? [{ inlineData: { mimeType: "image/jpeg", data: jpegBase64 } }] : []),
    ...(audio ? [{ inlineData: { mimeType: audio.mimeType, data: audio.base64 } }] : []),
  ];
  const deadline = Date.now() + budgetMs;

  let answered = false;
  const attempt = async (model: string): Promise<T> => {
    const left = deadline - Date.now();
    if (answered || left < 1500) throw new Error("skipped");
    try {
      const res = await withTimeout(
        getGemini().models.generateContent({
          model,
          contents: [{ role: "user", parts: [...media, { text: prompt }] }],
          // Room for the model's own thinking tokens as well as the short JSON answer.
          config: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 2048 },
        }),
        left,
        `${label} (${model})`,
      );
      const parsed = parse(res.text ?? "");
      if (!parsed) throw new Error("unusable reply");
      answered = true;
      return parsed;
    } catch (err) {
      console.error(`[${label}] ${model} failed:`, err instanceof Error ? err.message.slice(0, 200) : err);
      throw err;
    }
  };

  const first = attempt(PHOTO_MODELS[0]);
  const second = Promise.race([new Promise((r) => setTimeout(r, hedgeMs)), first.catch(() => undefined)]).then(() => attempt(PHOTO_MODELS[1]));
  try {
    return await Promise.any([first, second]);
  } catch {
    return null;
  }
}
