import type { AmcState } from "@aangan/core";
import type { Translate } from "./i18n";

/** Services a vendor can provide; the same list as the check in migration 0022. */
export const VENDOR_CATEGORIES = [
  "lift",
  "generator",
  "water_tank",
  "water_supply",
  "fire_safety",
  "security",
  "housekeeping",
  "pest_control",
  "garden",
  "cctv",
  "electrical",
  "plumbing",
  "other",
] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];

export const vendorCategoryLabel = (t: Translate, category: string) =>
  (VENDOR_CATEGORIES as readonly string[]).includes(category) ? t(`vendors.cat.${category as VendorCategory}`) : category;

/** "Ends in 12 days", "Ended 3 days ago", "Runs until 31 Mar 2027". */
export function amcText(t: Translate, s: AmcState, endLabel: string): string {
  switch (s.state) {
    case "none":
      return t("vendors.stateNone");
    case "active":
      return t("vendors.stateActive", { date: endLabel });
    case "renew_soon":
      return s.daysLeft === 0 ? t("vendors.stateEndsToday") : t("vendors.stateRenew", { days: s.daysLeft });
    case "expired":
      return t("vendors.stateExpired", { days: s.daysAgo });
  }
}

/** Badge colours by state, from the theme tokens so dark mode works. */
export const AMC_STYLES: Record<AmcState["state"], string> = {
  none: "bg-muted text-muted-foreground",
  active: "bg-brand-soft text-brand-strong",
  renew_soon: "bg-marigold-soft text-marigold-strong",
  expired: "bg-destructive/10 text-destructive",
};
