import { pickBestAge } from "../calc/age";
import { normalizeSurcharge } from "../calc/normalize";
import { fallbackPrice } from "../idealo/fallbackPrices";
import type { SearchResult } from "../idealo/types";
import type { InputFile, Item, ItemCategory, LeaseFacts } from "../types";
import type { ExtractedItem, Findings } from "./schemas";

// Provider-neutral logic around the LLM calls: batching, combining, post-processing and the
// heuristic used when a model call fails. Nothing here talks to a provider.

// ── extraction ───────────────────────────────────────────────────────────────

/** Images in groups of ≤ 10 (SPEC §6.2); documents and text go with the first batch. */
export function planBatches(files: InputFile[], maxImages = 10): InputFile[][] {
  const images = files.filter((f) => f.kind === "image");
  const others = files.filter((f) => f.kind !== "image");
  const batches: InputFile[][] = [];
  for (let i = 0; i < images.length; i += maxImages) batches.push(images.slice(i, i + maxImages));
  if (batches.length === 0) batches.push([]);
  batches[0] = [...others, ...batches[0]];
  return batches.filter((b) => b.length > 0);
}

export function combineLease(parts: Findings["lease"][]): Findings["lease"] {
  const sorted = [...parts].sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
  const out: Record<string, unknown> = {};
  for (const p of sorted) {
    for (const [k, v] of Object.entries(p)) {
      if (v !== undefined && !(k in out)) out[k] = v;
    }
  }
  return out as Findings["lease"];
}

/** Derive the stored LeaseFacts (normalized surcharge, source) from what the model reported. */
export function toLeaseFacts(raw: Findings["lease"]): { lease: LeaseFacts; warnings: string[] } {
  const warnings: string[] = [];
  const { surchargeAmount, surchargePeriod, confidence, ...rest } = raw;
  const lease: LeaseFacts = { ...rest, surchargeSource: "not_stated", confidence: confidence ?? 0 };

  if (surchargeAmount !== undefined && surchargePeriod) {
    lease.surchargeSource = "stated_in_document";
    // A percentage applies to the base (cold) rent only.
    const baseRent = rest.rentKind === "cold" ? rest.totalRentMonthly : undefined;
    const n = normalizeSurcharge({ amount: surchargeAmount, period: surchargePeriod, baseRent });
    if (n.monthly !== undefined) lease.surchargeMonthly = n.monthly;
    else warnings.push("The surcharge is given as a percentage. Enter the base rent or the surcharge in euros.");
  }
  return { lease, warnings };
}

// ── merge ────────────────────────────────────────────────────────────────────

const fileIds = (it: ExtractedItem) => new Set(it.evidence.map((e) => e.fileId));

/** Categories with entries from more than one file: these need a merge decision. */
export function categoriesNeedingMerge(items: ExtractedItem[]): Map<ItemCategory, number[]> {
  const byCategory = new Map<ItemCategory, number[]>();
  items.forEach((it, i) => byCategory.set(it.category, [...(byCategory.get(it.category) ?? []), i]));
  for (const [category, idxs] of byCategory) {
    const distinct = new Set(idxs.flatMap((i) => [...fileIds(items[i])]));
    if (idxs.length < 2 || distinct.size < 2) byCategory.delete(category);
  }
  return byCategory;
}

/** Combine entries that describe one object. Quantity: max, not sum. */
export function combineMembers(members: ExtractedItem[]): ExtractedItem {
  const base = [...members].sort((a, b) => b.confidence - a.confidence)[0];
  const age = pickBestAge(
    members.filter((m) => m.ageYears !== undefined).map((m) => ({ ageYears: m.ageYears!, source: m.ageSource })),
  );
  const attributes = { ...base.attributes };
  for (const m of members) {
    for (const [k, v] of Object.entries(m.attributes)) {
      const key = k as keyof typeof attributes;
      if (v && !attributes[key]) attributes[key] = v;
    }
  }
  return {
    ...base,
    attributes,
    quantity: Math.max(...members.map((m) => m.quantity)),
    confidence: Math.max(...members.map((m) => m.confidence)),
    isBuiltIn: members.some((m) => m.isBuiltIn),
    evidence: members.flatMap((m) => m.evidence),
    ...(age ? { ageYears: age.ageYears, ageSource: age.source } : {}),
  };
}

/** Valid partition: every index exactly once. */
export function validGroups(groups: { members: number[] }[], n: number): boolean {
  const seen = new Set<number>();
  for (const g of groups) {
    for (const i of g.members) {
      if (i >= n || seen.has(i)) return false;
      seen.add(i);
    }
  }
  return seen.size === n;
}

export function toItem(it: ExtractedItem, id: string): Item {
  const fitted = it.category === "fitted_kitchen";
  return {
    ...it,
    id,
    quantity: Math.max(1, Math.round(it.quantity)),
    included: !fitted,
    ...(fitted ? { exclusionReason: "fitted_kitchen" as const } : {}),
  };
}

// ── comparables ──────────────────────────────────────────────────────────────

export type PickOutcome = {
  indices: number[];
  /** true when the model failed and the price-based heuristic chose instead */
  heuristic: boolean;
};

export type PickRequest = { item: Item; results: SearchResult[] };

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Used only if the model call fails: drop implausible prices, take the 3 nearest the median. */
export function heuristicPick(item: Item, results: SearchResult[]): number[] {
  const ref = fallbackPrice(item.category);
  const plausible = results
    .map((r, i) => ({ i, price: r.price }))
    .filter((r) => r.price >= ref * 0.25 && r.price <= ref * 3);
  if (plausible.length === 0) return [];
  const mid = median(plausible.map((r) => r.price));
  return plausible
    .sort((a, b) => Math.abs(a.price - mid) - Math.abs(b.price - mid))
    .slice(0, 3)
    .map((r) => r.i);
}
