import { randomUUID } from "node:crypto";
import { assembleAnalysis } from "./calc/analysis";
import { getEnv } from "./env";
import type { PriceEvent } from "./events";
import { defaultPriceDeps, priceAll, type PriceDeps } from "./idealo/price";
import { extractFindings, mergeDuplicates, type ExtractionResult } from "./llm/client";
import { dropPersonalBelongings } from "./listing/belongings";
import { decideListing, dropStagedItems, listingNotices, type ListingContext } from "./listing/decide";
import { findTemporaryUseHints } from "./listing/hints";
import type { ListingMeta } from "./listing/schema";
import type { AnalysisResult, Eligibility, InputFile, Item, LeaseFacts } from "./types";

// Orchestration: Extract → Merge → (user review) → Price → Calculate (SPEC §6).
// Container code (API routes) calls these two steps; they hold no UI concerns.

export type ReviewDraft = {
  lease: LeaseFacts;
  items: Item[];
  imageNotes: ExtractionResult["imageNotes"];
  warnings: string[];
  /** which photos the model called staged / irrelevant, by file id */
  fileNotes: Record<string, string>;
  /** listing sessions only: staging decision, temporary-use and Berlin hints */
  context?: ListingContext;
  /** staged photos and no furnishing described: the check is skipped, the list is empty */
  skipped?: boolean;
};

export function pastedTextFile(text: string): InputFile {
  return {
    id: "pasted",
    kind: "text",
    originalName: "Pasted text",
    mimeType: "text/plain",
    payload: text,
    warnings: [],
  };
}

/**
 * Steps 1–3: what /api/extract returns for the review screen. For a listing from the extension,
 * pass `listing` so the staged-photo and temporary-use rules apply (EXTENSION_SPEC §4.5, §5.3).
 */
export async function extractDraft(files: InputFile[], opts: { listing?: { meta: ListingMeta; text: string } } = {}): Promise<ReviewDraft> {
  const extracted = await extractFindings(files);
  // Laptops, books, plants and other props are not furnishings (rule 12 of the extraction prompt; this is the safety net).
  const merged = await mergeDuplicates(dropPersonalBelongings(extracted.items).items);

  const stagedFileIds = extracted.imageNotes.filter((n) => n.kind === "staged").map((n) => n.fileId);
  const fileNotes: Record<string, string> = {};
  for (const n of extracted.imageNotes) if (n.kind === "staged" || n.kind === "irrelevant") fileNotes[n.fileId] = n.kind;

  // Text used to judge "furnished" and "a fitted kitchen is mentioned": the listing, else any text files.
  const text = opts.listing ? `${opts.listing.meta.title}\n${opts.listing.text}` : files.filter((f) => f.kind === "text").map((f) => f.payload).join("\n");

  // Never price furniture that isn't there: items seen only in staged photos are dropped.
  let items = dropStagedItems(merged.items, stagedFileIds, text).items;
  const warnings = [...extracted.warnings, ...merged.warnings];

  let context: ListingContext | undefined;
  let skipped = false;
  if (opts.listing) {
    const hints = [...new Set([...opts.listing.meta.temporaryUseHints, ...findTemporaryUseHints(text)])];
    context = decideListing({ text, stagingHints: opts.listing.meta.stagingHints, stagedFileIds, temporaryUseHints: hints });
    if (context.stagingMode === "skip") {
      items = [];
      skipped = true;
    }
    warnings.push(...listingNotices(context));
  } else if (stagedFileIds.length > 0) {
    warnings.push("Some photos appear to be virtually staged. We only counted furniture from the other photos and the description.");
  }

  return {
    lease: extracted.lease,
    items,
    imageNotes: extracted.imageNotes,
    warnings: [...new Set(warnings)],
    fileNotes,
    context,
    skipped,
  };
}

/** Steps 5–6: what /api/price streams. Emits events and returns the final result. */
export async function priceAndCalculate(args: {
  sessionId?: string;
  lease: LeaseFacts;
  items: Item[];
  eligibility?: Eligibility;
  emit?: (e: PriceEvent) => void;
  deps?: PriceDeps;
  warnings?: string[];
}): Promise<AnalysisResult> {
  const emit = args.emit ?? (() => {});
  const { prices, degradedReasons, usedSavedData } = await priceAll(args.items, emit, args.deps ?? defaultPriceDeps);

  const envMode = getEnv().IDEALO_MODE;
  const idealoMode: AnalysisResult["idealoMode"] =
    envMode === "replay" || degradedReasons.size > 0 || usedSavedData ? "replay" : envMode;

  const result = assembleAnalysis({
    sessionId: args.sessionId ?? randomUUID(),
    lease: args.lease,
    items: args.items,
    prices,
    eligibility: args.eligibility ?? {},
    idealoMode,
    warnings: args.warnings,
  });
  emit({ type: "done", result });
  return result;
}

/** Convenience for scripts and tests: extract and price in one go, with no review step. */
export async function runAnalysis(args: {
  text: string;
  eligibility?: Eligibility;
  emit?: (e: PriceEvent) => void;
  deps?: PriceDeps;
}): Promise<AnalysisResult> {
  const draft = await extractDraft([pastedTextFile(args.text)]);
  return priceAndCalculate({
    lease: draft.lease,
    items: draft.items,
    eligibility: args.eligibility,
    emit: args.emit,
    deps: args.deps,
    warnings: draft.warnings,
  });
}
