import type { Eligibility } from "../types";

/** The temporary-use caveat (SPEC §2.4). Also shown when a listing's wording points to temporary use. */
export const TEMPORARY_USE_CAVEAT =
  "The rent brake may not apply to genuine temporary-use lettings. The valuation still helps when comparing offers and negotiating. A tenants' association can check whether the lease is genuinely temporary.";

// SPEC §2.4. "unknown" never blocks and never warns on its own.
// Returned strings appear in CaveatsPanel.
export function eligibilityWarnings(e: Eligibility): string[] {
  const out: string[] = [];
  if (e.inBerlin === "no") {
    out.push(
      "The 2% guideline is specific to Berlin. The valuation is shown for reference only.",
    );
  }
  if (e.temporaryUse === "yes") {
    out.push(TEMPORARY_USE_CAVEAT);
  }
  if (e.roomInLandlordFlat === "yes") {
    out.push(
      "The rent brake may not apply to a furnished room inside the landlord's own flat. The valuation still helps when comparing offers and negotiating. A tenants' association can check your case.",
    );
  }
  if (e.newBuild === "yes") {
    out.push("New builds first used and rented after 1 October 2014 are exempt from the rent brake.");
  }
  if (e.modernised === "yes") {
    out.push("A comprehensively modernised flat may be exempt from the rent brake.");
  }
  return out;
}

/** Label for the formula depending on whether it applies directly (SPEC §2.4). */
export function formulaLabel(e: Eligibility): "Berlin guideline" | "Berlin guideline (used as reference)" {
  return e.inBerlin === "no" ? "Berlin guideline (used as reference)" : "Berlin guideline";
}
