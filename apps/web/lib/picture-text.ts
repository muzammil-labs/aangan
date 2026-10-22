import type { Translate } from "@/lib/i18n";

// Text for the generated pictures (the monthly report and the receipt, forwarded on WhatsApp).
//
// Telugu uses zero-width joiners (U+200C, U+200D) to control how letters join: క్లబ్‌హౌస్, హౌస్‌కీపింగ్, ఇన్‌బాక్స్.
// Browsers handle them invisibly. The picture renderer (next/og) works from the bundled Noto subsets, which have no glyph for
// them, and draws a visible vertical bar instead. Found by rendering the Telugu report picture and looking at it (22 Oct).
// Pictures therefore drop the two characters; the letters still read correctly, only a few conjuncts join where a person
// would have kept them apart. Screens are untouched.

export const stripJoiners = (s: string): string => s.replace(/[‌‍]/g, "");

/** A translator whose answers are safe to draw in a picture. */
export const pictureT = (t: Translate): Translate => (key, vars) => stripJoiners(t(key, vars));

/** A deep copy of ready-made picture data with every string made safe to draw. */
export const pictureView = <T,>(view: T): T => JSON.parse(JSON.stringify(view), (_k, v) => (typeof v === "string" ? stripJoiners(v) : v)) as T;
