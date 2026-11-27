import type { Item, ItemPrice } from "../types";

export function makeItem(over: Partial<Item> & Pick<Item, "id" | "category">): Item {
  return {
    label: over.id,
    attributes: {},
    quantity: 1,
    condition: "unknown",
    ageSource: "default",
    evidence: [],
    confidence: 0.9,
    included: true,
    isBuiltIn: false,
    ...over,
  };
}

export function makePrice(itemId: string, newPriceEach: number): ItemPrice {
  return { itemId, status: "matched", newPriceEach, matches: [], queryUsed: "" };
}
