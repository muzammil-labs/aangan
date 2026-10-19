/**
 * Primitive colours for places CSS variables can't reach: QR codes, printed documents, generated
 * images. Everything else uses the semantic Tailwind tokens. Must match the --palette-* values in
 * styles/theme.css (checked by tests/tokens.test.ts).
 */
export const palette = {
  white: "#FFFFFF",
  teal700: "#0F766E",
  teal900: "#134E4A",
  marigold500: "#F59E0B",
  stone900: "#1C1917",
} as const;
