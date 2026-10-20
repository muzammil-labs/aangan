// Spots an open complaint that is probably about the same problem, so a resident can add "me too" instead of filing a
// duplicate. Plain word overlap is enough here: residents describe the same lift or gate with the same few words.

const STOP = new Set([
  "the", "and", "for", "not", "are", "was", "has", "have", "been", "our", "its", "this", "that", "with", "from", "since",
  "near", "very", "please", "kindly", "today", "yesterday", "again", "still", "all", "any", "there", "here", "they", "them",
  "working", "work", "problem", "issue", "complaint", "block", "floor", "flat", "tower", "wing",
]);

/** Lower-cased content words of 3+ letters, with a trailing plural "s" removed ("lights" → "light"). */
export function contentWords(text: string): Set<string> {
  const words = text.toLowerCase().replace(/[^a-zऀ-౿\s]/g, " ").split(/\s+/);
  return new Set(words.filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)));
}

export interface SimilarCandidate {
  id: string;
  text: string;
  category: string;
}

/**
 * Ranks open complaints by how likely they describe the same problem as `text`: the share of the shorter text's words
 * that appear in both, plus a bonus when the category matches. Returns at most `limit` with a score of at least 0.5.
 */
export function findSimilar<T extends SimilarCandidate>(text: string, category: string | null, candidates: T[], limit = 3): (T & { score: number })[] {
  const mine = contentWords(text);
  if (mine.size === 0) return [];
  return candidates
    .map((c) => {
      const theirs = contentWords(c.text);
      if (theirs.size === 0) return { ...c, score: 0 };
      let shared = 0;
      for (const w of mine) if (theirs.has(w)) shared++;
      const overlap = shared / Math.min(mine.size, theirs.size);
      const score = shared === 0 ? 0 : overlap + (category && c.category === category ? 0.25 : 0);
      return { ...c, score: Math.round(score * 100) / 100 };
    })
    .filter((c) => c.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
