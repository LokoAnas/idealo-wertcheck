import { LUXURY_CONFIRM_EUR } from "../calc/constants";
import type { PriceEvent } from "../events";
import { pickComparables, type PickOutcome, type PickRequest } from "../llm/client";
import { median } from "../llm/helpers";
import type { Item, ItemPrice, PriceMatch } from "../types";
import { fallbackPrice } from "./fallbackPrices";
import { buildQueryPlan } from "./query";
import { searchProducts } from "./search";
import type { SearchHint, SearchOutcome, SearchResult } from "./types";
import { getUsage } from "./usage";

// Pricing via idealo (SPEC §6.6). Search runs for all items in parallel; the comparable pick is ONE
// model call for all items (free-tier budget). Items nothing suitable came back for get one retry
// round with the broader query (a second pick call), then the grey fallback estimate.

export type PriceDeps = {
  search: (query: string, hint: SearchHint) => Promise<SearchOutcome>;
  /** one call for all items */
  pickAll: (requests: PickRequest[]) => Promise<Record<string, PickOutcome>>;
  now?: () => Date;
  /** pause between item_priced events so rows appear one by one; 0 in tests */
  paceMs?: number;
};

export const defaultPriceDeps: PriceDeps = {
  search: searchProducts,
  pickAll: pickComparables,
  paceMs: 90,
};

export { median };

export type PriceAllResult = {
  prices: ItemPrice[];
  degradedReasons: Set<NonNullable<SearchOutcome["degradedReason"]>>;
  usedSavedData: boolean;
};

type Work = {
  item: Item;
  queries: string[];
  attempt: number;
  queryUsed: string;
  done?: ItemPrice;
  failed?: boolean;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function buildPrice(
  item: Item,
  query: string,
  chosen: SearchResult[],
  pick: PickOutcome,
  source: SearchOutcome["source"],
  fetchedAt: string,
): ItemPrice {
  const matches: PriceMatch[] = chosen.map((r) => ({
    productName: r.name,
    price: r.price,
    url: r.url,
    productRefFetchedAt: fetchedAt,
  }));
  const newPriceEach = median(chosen.map((r) => r.price));

  // Plausibility guard (§6.6 step 6) and luxury confirmation (§11 #26)
  const ref = fallbackPrice(item.category);
  const notes: string[] = [];
  if (ref > 0 && (newPriceEach > ref * 3 || newPriceEach < ref * 0.25)) notes.push("Check this price.");
  if (newPriceEach > LUXURY_CONFIRM_EUR) notes.push("High price: please confirm it is right.");
  if (pick.heuristic) notes.push("Comparable products were chosen without an AI check.");
  if (source === "fixture_nearest") notes.push("Saved idealo prices for a similar product.");

  return {
    itemId: item.id,
    status: notes.length > 0 ? "low_confidence" : "matched",
    newPriceEach,
    matches,
    queryUsed: query,
    note: notes.length > 0 ? notes.join(" ") : undefined,
  };
}

/** Price all included items. Emits events as results settle and returns every price. */
export async function priceAll(
  items: Item[],
  emit: (e: PriceEvent) => void = () => {},
  deps: PriceDeps = defaultPriceDeps,
): Promise<PriceAllResult> {
  const fetchedAt = (deps.now?.() ?? new Date()).toISOString();
  const works: Work[] = items
    .filter((i) => i.included)
    .map((item) => {
      const plan = buildQueryPlan(item);
      return { item, queries: [plan.primary, ...(plan.retry ? [plan.retry] : [])], attempt: 0, queryUsed: plan.primary };
    });
  const degradedReasons = new Set<NonNullable<SearchOutcome["degradedReason"]>>();
  let usedSavedData = false;

  const usage = getUsage();
  if (usage.warn) emit({ type: "budget_warning", used: usage.used, budget: usage.budget, exhausted: usage.exhausted });
  works.forEach((w) => emit({ type: "item_started", itemId: w.item.id, label: w.item.label }));

  const settle = async (w: Work, price: ItemPrice) => {
    w.done = price;
    emit({ type: "item_priced", itemId: w.item.id, price });
    if (deps.paceMs) await sleep(deps.paceMs);
  };

  // At most two rounds: the specific query, then the broader retry.
  for (let round = 0; round < 2; round++) {
    const pending = works.filter((w) => !w.done && !w.failed && w.attempt < w.queries.length);
    if (pending.length === 0) break;

    // 1. search for every pending item in parallel (rate limiting happens inside the search layer)
    const found = await Promise.all(
      pending.map(async (w) => {
        const query = w.queries[w.attempt];
        w.queryUsed = query;
        try {
          const outcome = await deps.search(query, { category: w.item.category });
          if (outcome.degradedReason && !degradedReasons.has(outcome.degradedReason)) {
            degradedReasons.add(outcome.degradedReason);
            emit({ type: "degraded", reason: outcome.degradedReason });
          }
          if (outcome.source === "fixture" || outcome.source === "fixture_nearest") usedSavedData = true;
          // TODO(adapter): results without a price could be completed via get_product_details.
          const usable = outcome.results.filter((r) => Number.isFinite(r.price) && r.price > 0);
          return { w, usable, source: outcome.source };
        } catch (err) {
          // Log the type only, never content (SPEC §8)
          w.failed = true;
          emit({ type: "item_failed", itemId: w.item.id, error: err instanceof Error ? err.name : "error" });
          return { w, usable: [] as SearchResult[], source: "none" as const };
        }
      }),
    );

    // 2. ONE model call picks comparables for all of them
    const withResults = found.filter((f) => f.usable.length > 0);
    const picks = withResults.length > 0 ? await deps.pickAll(withResults.map((f) => ({ item: f.w.item, results: f.usable }))) : {};

    // 3. settle: priced now, or on to the broader query
    for (const f of found) {
      if (f.w.failed) continue;
      const pick = picks[f.w.item.id];
      if (f.usable.length > 0 && pick && pick.indices.length > 0) {
        const chosen = pick.indices.map((i) => f.usable[i]);
        await settle(f.w, buildPrice(f.w.item, f.w.queryUsed, chosen, pick, f.source, fetchedAt));
      } else {
        f.w.attempt += 1;
      }
    }
  }

  // Nothing suitable: grey estimate, never presented as an idealo price (§6.6 step 5)
  for (const w of works) {
    if (w.done || w.failed) continue;
    await settle(w, {
      itemId: w.item.id,
      status: "fallback",
      newPriceEach: fallbackPrice(w.item.category),
      matches: [],
      queryUsed: w.queryUsed,
      note: degradedReasons.size > 0 ? "Estimate: idealo prices weren't available." : "Estimate: no idealo match.",
    });
  }

  const prices = works.map((w) =>
    w.done ?? { itemId: w.item.id, status: "failed" as const, matches: [], queryUsed: w.queryUsed, note: "Pricing failed. You can retry or enter a price." },
  );
  return { prices, degradedReasons, usedSavedData };
}
