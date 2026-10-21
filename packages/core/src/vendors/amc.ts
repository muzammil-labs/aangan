import { daysBetween } from "../payments/dues";

/** Contracts ending within this many days are flagged for renewal. */
export const RENEWAL_WINDOW_DAYS = 30;

export type AmcState =
  | { state: "none" }
  | { state: "active"; daysLeft: number }
  | { state: "renew_soon"; daysLeft: number }
  | { state: "expired"; daysAgo: number };

/**
 * Where a maintenance contract stands on `today` (both YYYY-MM-DD, India time). A contract runs through its end date,
 * so it expires the day after. amcState("2026-11-10", "2026-10-21") → { state: "renew_soon", daysLeft: 20 }.
 */
export function amcState(amcEnd: string | null, today: string): AmcState {
  if (!amcEnd) return { state: "none" };
  const days = daysBetween(today, amcEnd);
  if (days < 0) return { state: "expired", daysAgo: -days };
  return days <= RENEWAL_WINDOW_DAYS ? { state: "renew_soon", daysLeft: days } : { state: "active", daysLeft: days };
}

const RANK: Record<AmcState["state"], number> = { expired: 0, renew_soon: 1, active: 2, none: 3 };

/** Orders vendors so what needs attention comes first: expired, then renewing soonest, then the rest by end date. */
export function byRenewal<T extends { amc_end: string | null; name: string }>(vendors: T[], today: string): T[] {
  return [...vendors].sort((a, b) => {
    const r = RANK[amcState(a.amc_end, today).state] - RANK[amcState(b.amc_end, today).state];
    if (r) return r;
    if (a.amc_end && b.amc_end && a.amc_end !== b.amc_end) return a.amc_end < b.amc_end ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Uppercases a typed GSTIN and drops spaces and dashes: "36 aaaco-1234a1z5" → "36AAACO1234A1Z5". */
export function normaliseGstin(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "");
}

/**
 * A GSTIN is 15 characters: state code, PAN, entity number, "Z", then a check character computed from the first
 * 14 (GSTN's mod-36 scheme). Catches most typing mistakes before they reach a contract record.
 */
export function isValidGstin(gstin: string): boolean {
  if (!GSTIN_SHAPE.test(gstin)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GSTIN_CHARS.indexOf(gstin[i]!) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36] === gstin[14];
}
