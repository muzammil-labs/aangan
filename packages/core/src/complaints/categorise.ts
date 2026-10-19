// Free, instant complaint categorisation from text (docs/specs/architecture.md §5.1: rules first).
// Used while AI is switched off (trials, no credits) and as the fallback when AI fails.
// Keywords cover English plus common Hindi/Urdu and Telugu words typed in Latin script.

export type CategoryKey =
  | "plumbing" | "electrical" | "lift" | "water_supply" | "housekeeping" | "security"
  | "parking" | "garden" | "pest_control" | "civil" | "noise" | "other";

const RULES: Array<[CategoryKey, RegExp]> = [
  ["lift", /\b(lift|elevator|liftu)\b/],
  ["water_supply", /\b(no water|water (supply|cut|shortage|not coming|pressure)|tanker|sump|overhead tank|pani nahi|neellu raa|neeru raa|motor (not|off))\b/],
  ["plumbing", /\b(leak\w*|tap|pipe|drain\w*|block(ed|age)|clog\w*|toilet|flush|commode|sink|basin|seepage from pipe|nal|tapu|leakage)\b/],
  ["electrical", /\b(light|bulb|tube ?light|power|current|electric\w*|switch|socket|wire|wiring|mcb|fuse|short circuit|spark\w*|bijli|karent|street ?light|generator|dg)\b/],
  ["pest_control", /\b(cockroach\w*|rat|rats|mice|mouse|termite\w*|mosquito\w*|pest\w*|bed ?bugs?|ants|snake|dengue)\b/],
  ["housekeeping", /\b(garbage|trash|dustbin|bin|clean\w*|dirty|smell\w*|stink\w*|sweep\w*|mop\w*|kachra|chetta|waste)\b/],
  ["security", /\b(security|guard|gate|stranger|theft|thief|stolen|cctv|camera|intruder|watchman|suspicious)\b/],
  ["parking", /\b(parking|parked|car|bike|scooter|vehicle|slot|wrong(ly)? park\w*)\b/],
  ["garden", /\b(garden|lawn|grass|plants?|trees?|hedge|landscap\w*)\b/],
  ["noise", /\b(noise|noisy|loud|music|party|barking|disturb\w*|shor)\b/],
  ["civil", /\b(crack\w*|seepage|damp\w*|plaster|paint\w*|tile\w*|ceiling|wall|roof|waterproof\w*|broken (door|window|railing)|railing)\b/],
];

/** Best-guess category for a complaint's text; "other" when nothing matches. */
export function categorise(text: string): CategoryKey {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ")} `;
  for (const [key, re] of RULES) if (re.test(t)) return key;
  return "other";
}

/** A short title from the description when the resident didn't type one. */
export function suggestTitle(text: string): string {
  const firstLine = text.trim().split(/\r?\n/)[0] ?? "";
  const clean = firstLine.replace(/\s+/g, " ").trim();
  if (clean.length <= 60) return clean;
  const cut = clean.slice(0, 60);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 30 ? cut.lastIndexOf(" ") : 60)}…`;
}
