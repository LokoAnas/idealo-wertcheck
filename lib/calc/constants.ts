import type { Condition } from "../types";

// Source: "Berliner Leitlinien für Möblierungszuschläge bei Wohnraum" (Berlin Senate, berlin.de).
// The guideline allows 2% of the furniture's current value per month,
// with a useful life of 10 years. Not legally binding.
export const MONTHLY_RATE = 0.02;
export const USEFUL_LIFE_YEARS = 10;

/** Age assumed for `bestEstimate` when nothing better is known. Always labelled "assumed". */
export const DEFAULT_AGE_YEARS = 3;

/** Used only when no landlord/label/model age exists (SPEC §6.5). `unknown` → DEFAULT_AGE_YEARS. */
export const CONDITION_AGE_YEARS: Record<Exclude<Condition, "unknown">, number> = {
  new: 0,
  good: 3,
  worn: 6,
  damaged: 8,
};

/** Rent brake allows 10% above the local comparative rent (RentBrakePanel, SPEC §6.7). */
export const RENT_BRAKE_FACTOR = 1.1;

/** Verdict thresholds on charged / allNew.fairMonthlyMax (SPEC §5.1). */
export const VERDICT_THRESHOLDS = { slightlyAbove: 1.5, wellAbove: 3.0 } as const;

/** Above this new price, ask the user to confirm (SPEC §11 #26). */
export const LUXURY_CONFIRM_EUR = 3000;
