import type { Verdict } from "../types";
import { VERDICT_THRESHOLDS } from "./constants";

export type VerdictResult = {
  verdict: Verdict;
  /** charged / fairMonthlyMax; undefined when not computable */
  ratio?: number;
  /** fair max is €0 but a surcharge is charged: UI shows the special message (SPEC §5.1) */
  noSurchargeJustified: boolean;
};

export function computeVerdict(charged: number | undefined, fairMonthlyMax: number): VerdictResult {
  if (charged === undefined || Number.isNaN(charged)) {
    return { verdict: "cannot_compare", noSurchargeJustified: false };
  }
  if (fairMonthlyMax <= 0) {
    // Nothing the guideline would allow. A positive surcharge is then far above.
    return charged > 0
      ? { verdict: "far_above", noSurchargeJustified: true }
      : { verdict: "cannot_compare", noSurchargeJustified: false };
  }
  const ratio = charged / fairMonthlyMax;
  let verdict: Verdict;
  if (ratio <= 1) verdict = "within";
  else if (ratio <= VERDICT_THRESHOLDS.slightlyAbove) verdict = "slightly_above";
  else if (ratio <= VERDICT_THRESHOLDS.wellAbove) verdict = "well_above";
  else verdict = "far_above";
  return { verdict, ratio, noSurchargeJustified: false };
}
