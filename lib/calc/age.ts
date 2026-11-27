import type { AgeSource, Item } from "../types";
import { CONDITION_AGE_YEARS, DEFAULT_AGE_YEARS } from "./constants";

// SPEC §6.5. Highest priority wins.
const PRIORITY: AgeSource[] = [
  "user_entered",
  "landlord_stated",
  "label_date",
  "model_release_year",
  "condition_estimate",
  "default",
];

export type AgeCandidate = { ageYears: number; source: AgeSource };

/** Pick the candidate with the highest-priority source. */
export function pickBestAge(candidates: AgeCandidate[]): AgeCandidate | undefined {
  return [...candidates].sort(
    (a, b) => PRIORITY.indexOf(a.source) - PRIORITY.indexOf(b.source),
  )[0];
}

export type ResolvedAge = { ageYears: number; ageSource: AgeSource };

/**
 * Age used for the `bestEstimate` scenario. `allNew` always uses 0 and never calls this.
 * A stored age with a real source wins; otherwise fall back on condition, then the default.
 */
export function resolveAge(item: Pick<Item, "ageYears" | "ageSource" | "condition">): ResolvedAge {
  const hasRealAge =
    item.ageYears !== undefined &&
    item.ageSource !== "default" &&
    item.ageSource !== "condition_estimate";
  if (hasRealAge) return { ageYears: Math.max(0, item.ageYears!), ageSource: item.ageSource };

  if (item.condition !== "unknown") {
    return { ageYears: CONDITION_AGE_YEARS[item.condition], ageSource: "condition_estimate" };
  }
  return { ageYears: DEFAULT_AGE_YEARS, ageSource: "default" };
}

/** True when the shown age is an assumption (UI marks these with *). */
export function isAssumedAge(source: AgeSource): boolean {
  return source === "default" || source === "condition_estimate";
}
