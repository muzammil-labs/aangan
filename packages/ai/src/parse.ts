// Pure helpers for handling model output. Kept free of SDK imports so they can be unit tested.

export interface GroundingChunk {
  web?: { uri?: string; title?: string };
}

export interface GroundingSource {
  uri: string;
  title: string;
}

/** Strips markdown fences / surrounding prose from a model reply and parses the JSON object inside. Throws on invalid JSON. */
export function parseModelJson<T = unknown>(raw: string): T {
  const cleaned = raw
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .replace(/^\s*[\r\n]+/, "")
    .trim();
  const jsonStart = cleaned.indexOf("{");
  const jsonEnd = cleaned.lastIndexOf("}");
  const jsonStr = jsonStart !== -1 && jsonEnd !== -1
    ? cleaned.slice(jsonStart, jsonEnd + 1)
    : cleaned;
  return JSON.parse(jsonStr);
}

/** Search-grounding chunks → citable sources; chunks without a URI are dropped and a missing title falls back to the URI. */
export function extractSources(chunks: GroundingChunk[]): GroundingSource[] {
  return chunks
    .map((c) => c.web)
    .filter((w): w is { uri: string; title?: string } => !!w?.uri)
    .map((w) => ({ uri: w.uri, title: w.title ?? w.uri }));
}
