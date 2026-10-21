import type { Translate } from "./i18n";

/** Kinds of emergency contact; the same list as the check in migration 0022. */
export const EMERGENCY_KINDS = [
  "security_desk",
  "hospital",
  "ambulance",
  "doctor",
  "fire",
  "police",
  "lift_rescue",
  "electricity",
  "water",
  "gas",
  "plumber",
  "electrician",
  "committee",
  "other",
] as const;
export type EmergencyKind = (typeof EMERGENCY_KINDS)[number];

export const emergencyKindLabel = (t: Translate, kind: string) =>
  (EMERGENCY_KINDS as readonly string[]).includes(kind) ? t(`emergency.kind.${kind as EmergencyKind}`) : kind;
