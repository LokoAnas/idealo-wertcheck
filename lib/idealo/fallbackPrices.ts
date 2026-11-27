import type { ItemCategory } from "../types";

// Rough reference prices in EUR (SPEC §6.6). ONLY used when idealo fails or for the
// plausibility guard. Always labelled as estimates in the UI, never as idealo prices.
export const FALLBACK_PRICES: Record<ItemCategory, number> = {
  sofa: 450, armchair: 200, bed_frame: 250, mattress: 200, wardrobe: 200, dresser: 130,
  nightstand: 50, dining_table: 150, chair: 50, desk: 130, office_chair: 120, shelf: 70,
  tv_stand: 90, coffee_table: 70, rug: 80, lamp: 40, curtains: 40, mirror: 40,
  fridge: 350, freezer: 300, washing_machine: 400, dryer: 450, dishwasher: 400,
  microwave: 90, coffee_machine: 60, tv: 350, kitchenware_set: 80, bedding_set: 50,
  other: 100,
  // Not in the SPEC table. Built-ins are priced like their free-standing equivalents;
  // the fitted kitchen is excluded and never priced.
  built_in_wardrobe: 200, bathroom_cabinet: 60, fitted_kitchen: 0,
};

export function fallbackPrice(category: ItemCategory): number {
  return FALLBACK_PRICES[category];
}
