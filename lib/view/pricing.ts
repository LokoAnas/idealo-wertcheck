import type { PricingRowView } from "@/components/types";
import type { Item, ItemPrice } from "../types";

export type ItemPricingStatus = "queued" | "searching" | "priced" | "failed";

export function pricingRows(
  items: Item[],
  status: Record<string, ItemPricingStatus>,
  prices: Record<string, ItemPrice>,
): PricingRowView[] {
  return items
    .filter((i) => i.included)
    .map((i) => {
      const s = status[i.id] ?? "queued";
      const p = prices[i.id];
      if (s === "priced" && p) {
        return {
          id: i.id,
          label: i.label,
          status: p.status === "fallback" ? "estimate" : "done",
          matches: p.matches.length,
          price: p.newPriceEach,
        } as PricingRowView;
      }
      return { id: i.id, label: i.label, status: s === "priced" ? "failed" : s } as PricingRowView;
    });
}
