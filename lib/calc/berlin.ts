import type { Item, ItemPrice, Scenario } from "../types";
import { MONTHLY_RATE, USEFUL_LIFE_YEARS } from "./constants";
import { resolveAge } from "./age";

// Berlin furnished-rent guideline formula (SPEC §2.1). Full precision internally;
// round to whole euros only for display.

export function remainingFraction(ageYears: number, usefulLifeYears = USEFUL_LIFE_YEARS): number {
  return Math.max(0, 1 - Math.max(0, ageYears) / usefulLifeYears);
}

export function currentValue(newPriceEach: number, quantity: number, ageYears: number): number {
  return newPriceEach * Math.max(1, quantity) * remainingFraction(ageYears);
}

export type ScenarioName = "allNew" | "bestEstimate";

export type ValuedLine = {
  item: Item;
  price: ItemPrice;
  newPriceEach: number;
  ageYears: number;
  value: number;
};

/** Included items that have a price, with the value under the given scenario. */
export function valueLines(
  items: Item[],
  prices: ItemPrice[],
  scenario: ScenarioName,
): ValuedLine[] {
  const priceById = new Map(prices.map((p) => [p.itemId, p]));
  const lines: ValuedLine[] = [];
  for (const item of items) {
    if (!item.included) continue;
    const price = priceById.get(item.id);
    if (!price || price.newPriceEach === undefined) continue;
    const ageYears = scenario === "allNew" ? 0 : resolveAge(item).ageYears;
    lines.push({
      item,
      price,
      newPriceEach: price.newPriceEach,
      ageYears,
      value: currentValue(price.newPriceEach, item.quantity, ageYears),
    });
  }
  return lines;
}

export function computeScenario(items: Item[], prices: ItemPrice[], scenario: ScenarioName): Scenario {
  const itemsValue = valueLines(items, prices, scenario).reduce((sum, l) => sum + l.value, 0);
  return { itemsValue, fairMonthlyMax: itemsValue * MONTHLY_RATE };
}

/** Included items that have no usable price (failed, not yet priced). */
export function unpricedIncludedItems(items: Item[], prices: ItemPrice[]): Item[] {
  const priced = new Set(
    prices.filter((p) => p.newPriceEach !== undefined).map((p) => p.itemId),
  );
  return items.filter((i) => i.included && !priced.has(i.id));
}

/** SPEC §2.3: few movable pieces alone rarely justify a surcharge. */
export function fewMovableItemsWarning(items: Item[]): string | undefined {
  const included = items.filter((i) => i.included);
  const movable = included.filter((i) => !i.isBuiltIn);
  if (movable.length < 3) {
    return "A few single pieces usually don't justify a furniture surcharge at all.";
  }
  return undefined;
}
