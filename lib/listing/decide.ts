import { eligibilityWarnings, TEMPORARY_USE_CAVEAT } from "../calc/eligibility";
import type { Item } from "../types";
import { hasFurnishedWords, hasStudentWords } from "./hints";

// Staged photos and temporary-use wording: the decision logic of EXTENSION_SPEC §4.5 and §5.3.

export const STAGING_SKIP_NOTICE =
  "These photos appear to be virtually staged. The furniture shown may not be included in the flat.";
export const STAGING_PARTIAL_NOTICE =
  "Some photos appear to be virtually staged. We only counted furniture from the other photos and the description.";
export const STUDENT_NOTICE = "Student residences can be exempt from parts of rent regulation.";

export type StagingMode =
  /** nothing suggests staging */
  | "none"
  /** staged and the listing isn't described as furnished: skip the check, offer the manual list */
  | "skip"
  /** staged but described as furnished: count only the other photos and the text */
  | "partial";

export type ListingContext = {
  furnished: boolean;
  stagingMode: StagingMode;
  stagedFileIds: string[];
  temporaryUse: boolean;
  studentHousing: boolean;
  /** "yes" when the listing text names Berlin; otherwise the panel asks */
  inBerlin: "yes" | "unknown";
};

/**
 * `stagingHints`: phrases the extension found on the page. `stagedFileIds`: photos the model marked
 * "staged". Either one counts as detection (EXTENSION_SPEC §4.5 table).
 */
export function decideListing(args: {
  text: string;
  stagingHints: string[];
  stagedFileIds: string[];
  temporaryUseHints: string[];
}): ListingContext {
  const furnished = hasFurnishedWords(args.text);
  const detected = args.stagingHints.length > 0 || args.stagedFileIds.length > 0;
  return {
    furnished,
    stagingMode: !detected ? "none" : furnished ? "partial" : "skip",
    stagedFileIds: args.stagedFileIds,
    temporaryUse: args.temporaryUseHints.length > 0,
    studentHousing: hasStudentWords(args.temporaryUseHints),
    inBerlin: /berlin/i.test(args.text) ? "yes" : "unknown",
  };
}

/**
 * Never price furniture that isn't there. Items whose only evidence is staged photos are dropped.
 * A fitted kitchen may be real in a staged photo, so it survives only if the text mentions one.
 */
export function dropStagedItems(items: Item[], stagedFileIds: string[], text: string): { items: Item[]; dropped: number } {
  if (stagedFileIds.length === 0) return { items, dropped: 0 };
  const staged = new Set(stagedFileIds);
  const mentionsKitchen = /einbauk(ü|ue)che|fitted kitchen/i.test(text);
  const kept = items.filter((it) => {
    const onlyStaged = it.evidence.length > 0 && it.evidence.every((e) => staged.has(e.fileId));
    if (!onlyStaged) return true;
    return it.category === "fitted_kitchen" && mentionsKitchen;
  });
  return { items: kept, dropped: items.length - kept.length };
}

/** Notices shown with the result (English; translated in the browser). */
export function listingNotices(ctx: ListingContext): string[] {
  const out: string[] = [];
  if (ctx.stagingMode === "skip") out.push(STAGING_SKIP_NOTICE);
  if (ctx.stagingMode === "partial") out.push(STAGING_PARTIAL_NOTICE);
  if (ctx.temporaryUse) out.push(TEMPORARY_USE_CAVEAT);
  if (ctx.studentHousing) out.push(STUDENT_NOTICE);
  return out;
}

/** Keep eligibilityWarnings and the listing notices from repeating the temporary-use caveat. */
export function withoutDuplicates(notices: string[], eligibility: Parameters<typeof eligibilityWarnings>[0]): string[] {
  const already = new Set(eligibilityWarnings(eligibility));
  return notices.filter((n) => !already.has(n));
}
