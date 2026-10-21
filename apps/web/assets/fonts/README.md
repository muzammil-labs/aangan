# Fonts for generated pictures (the monthly report, and later the receipt)

The image renderer (`next/og`) draws text with only the fonts it is given, and otherwise tries to download one from
Google at request time, which fails offline and is slow. These are bundled so Telugu, English and the rupee sign
always render:

| File | What | Source |
|---|---|---|
| `NotoSansTelugu-400/700.woff` | Telugu | `@fontsource/noto-sans-telugu` 5.3.0 (Telugu subset) |
| `NotoSans-latin-400/700.woff` | English and numerals | `@fontsource/noto-sans` 5.3.0 (Latin subset) |
| `NotoSans-rupee-400/700.woff` | the rupee sign (U+20B9) only | same package's Devanagari subset, cut down to one glyph with `fonttools` (about 1 KB each) |

All are under the SIL Open Font License 1.1 (`NotoSans-OFL.txt`, `NotoSansTelugu-OFL.txt`), which allows bundling.
Total about 150 KB. Loaded by `lib/report-fonts.ts`; traced into the server bundle by `outputFileTracingIncludes` in
`next.config.ts`.
