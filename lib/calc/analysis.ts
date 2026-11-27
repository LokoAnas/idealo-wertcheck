import type { AnalysisResult, Eligibility, Item, ItemPrice, LeaseFacts } from "../types";
import { computeScenario, fewMovableItemsWarning, unpricedIncludedItems } from "./berlin";
import { REQUIRED_CAVEATS } from "./caveats";
import { eligibilityWarnings } from "./eligibility";
import { computeVerdict } from "./verdict";

const COMPUTED_WARNING = /could not be priced|single pieces usually don't justify/;

/** Warnings derived from the numbers; recomputed on every assemble so edits clear them. */
export function isComputedWarning(w: string): boolean {
  return COMPUTED_WARNING.test(w);
}

export type AssembleInput = {
  sessionId: string;
  lease: LeaseFacts;
  items: Item[];
  prices: ItemPrice[];
  eligibility: Eligibility;
  idealoMode: AnalysisResult["idealoMode"];
  warnings?: string[];
  generatedAt?: string;
};

/**
 * Pure calculation, no LLM or idealo. Used by the pricing pipeline and by
 * /api/recalculate when the user edits a price, age or surcharge on the report.
 */
export function assembleAnalysis(input: AssembleInput): AnalysisResult {
  const { lease, items, prices } = input;
  const allNew = computeScenario(items, prices, "allNew");
  const bestEstimate = computeScenario(items, prices, "bestEstimate");

  const charged = lease.surchargeMonthly;
  const { verdict, ratio } = computeVerdict(charged, allNew.fairMonthlyMax);
  const overpaymentMonthly =
    charged !== undefined ? Math.max(0, charged - allNew.fairMonthlyMax) : undefined;

  const warnings = (input.warnings ?? []).filter((w) => !isComputedWarning(w));
  const few = fewMovableItemsWarning(items);
  if (few) warnings.push(few);
  const unpriced = unpricedIncludedItems(items, prices);
  if (unpriced.length > 0) {
    warnings.push(
      `${unpriced.length} item${unpriced.length === 1 ? "" : "s"} could not be priced and ${unpriced.length === 1 ? "is" : "are"} not counted.`,
    );
  }

  return {
    sessionId: input.sessionId,
    lease,
    items,
    prices,
    scenarios: { allNew, bestEstimate },
    charged,
    ratioAllNew: ratio,
    overpaymentMonthlyAllNew: overpaymentMonthly,
    overpaymentYearlyAllNew: overpaymentMonthly !== undefined ? overpaymentMonthly * 12 : undefined,
    verdict,
    eligibility: Object.fromEntries(
      Object.entries(input.eligibility).filter(([, v]) => v !== undefined),
    ) as AnalysisResult["eligibility"],
    caveats: [...REQUIRED_CAVEATS, ...eligibilityWarnings(input.eligibility)],
    warnings,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    idealoMode: input.idealoMode,
  };
}
