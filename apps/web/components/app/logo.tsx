import { cn, palette } from "@aangan/ui";

// Aangan's mark: a courtyard arch (the "aangan") with a marigold sun, on a rounded tile.
// Same drawing as the app icons (scripts/generate-icons.mjs). Rules: docs/brand-guidelines.md §3.

type Tone = "brand" | "reversed" | "print";
const TONES: Record<Tone, [tile: string, arch: string]> = {
  // primary is #0F766E/white in light mode and bright teal/deep teal in dark, so the tile stands out on both.
  brand: ["var(--color-primary)", "var(--color-primary-foreground)"],
  reversed: ["var(--color-on-brand-surface)", "var(--color-brand-surface)"],
  // Receipts and posters are printed on white in any theme.
  print: [palette.teal700, palette.white],
};

/**
 * tone "brand" (default) sits on page backgrounds and cards; "reversed" sits on the teal brand surface;
 * "print" is fixed colours for always-white printed pages. brand/reversed follow the theme tokens.
 */
export function LogoMark({ tone = "brand", className }: { tone?: Tone; className?: string }) {
  const [tile, arch] = TONES[tone];
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" focusable="false" className={cn("size-7 shrink-0", className)}>
      <rect width="512" height="512" rx="112" fill={tile} />
      <path d="M136 400V240A120 120 0 0 1 376 240V400H308V244A52 52 0 0 0 204 244V400Z" fill={arch} />
      <circle cx="256" cy="300" r="30" fill={palette.marigold500} />
      <rect x="112" y="400" width="288" height="28" rx="14" fill={arch} />
    </svg>
  );
}

/** Mark + wordmark. The wordmark takes the surrounding text colour. */
export function Logo({
  tone = "brand",
  size = "md",
  className,
}: {
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = { sm: ["size-6", "text-base"], md: ["size-7", "text-lg"], lg: ["size-9", "text-2xl"] }[size];
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark tone={tone} className={sizes[0]} />
      <span className={cn("font-semibold tracking-tight", sizes[1])}>Aangan</span>
    </span>
  );
}
