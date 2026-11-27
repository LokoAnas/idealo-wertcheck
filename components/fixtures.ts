import { assembleAnalysis } from "@/lib/calc/analysis";
import { EXAMPLE_LEASE, EXAMPLE_TEXT } from "@/lib/example";
import { defaultLetterFields } from "@/lib/letter/template";
import { reportView } from "@/lib/view/report";
import { categoryOptions } from "@/lib/view/categories";
import { translate } from "@/lib/i18n";
import { ELIGIBILITY_QUESTIONS, defaultEligibility, leaseToForm, notCountedItems, reviewItems } from "@/lib/view/review";
import { pricingRows } from "@/lib/view/pricing";
import type { AnalysisResult, Item, ItemPrice, LeaseFacts } from "@/lib/types";
import type { FileChipView, PricingRowView, ReportView } from "./types";

// Sample data from SPEC §13 so every presentational component can be rendered on its own
// (see /dev). Items and prices are the demo case: 40 m² flat in Berlin-Neukölln, €380 surcharge.

const base: Pick<Item, "condition" | "ageSource" | "evidence" | "confidence" | "isBuiltIn" | "included" | "quantity"> = {
  condition: "good", ageSource: "default", evidence: [], confidence: 0.9, isBuiltIn: false, included: true, quantity: 1,
};

export const fixtureItems: Item[] = [
  { ...base, id: "item_01", category: "sofa", label: "3-seater fabric sofa, grey", attributes: { size: "3-seater", material: "fabric", color: "grey" } },
  { ...base, id: "item_02", category: "bed_frame", label: "Double bed 140×200 + mattress", attributes: { size: "140x200" } },
  { ...base, id: "item_03", category: "wardrobe", label: "2-door wardrobe, white", attributes: { size: "2-door", color: "white" } },
  { ...base, id: "item_04", category: "dining_table", label: "Dining table + 2 chairs", attributes: {} },
  { ...base, id: "item_05", category: "fridge", label: "Fridge-freezer", attributes: {}, condition: "unknown", ageYears: 3, ageSource: "label_date" },
  { ...base, id: "item_06", category: "washing_machine", label: "Washing machine", attributes: {}, confidence: 0.5 },
  { ...base, id: "item_07", category: "fitted_kitchen", label: "Fitted kitchen", attributes: {}, included: false, exclusionReason: "fitted_kitchen", isBuiltIn: true },
];

const price = (itemId: string, p: number, matches: number, over: Partial<ItemPrice> = {}): ItemPrice => ({
  itemId,
  status: "matched",
  newPriceEach: p,
  matches: Array.from({ length: matches }, (_, i) => ({
    productName: `Comparable ${i + 1}`,
    price: p,
    url: `https://www.idealo.de/preisvergleich/example/${itemId}-${i + 1}.html`,
    productRefFetchedAt: "2026-11-27T12:00:00.000Z",
  })),
  queryUsed: "",
  ...over,
});

export const fixturePrices: ItemPrice[] = [
  price("item_01", 399, 3), price("item_02", 349, 4), price("item_03", 179, 5),
  price("item_04", 149, 3), price("item_05", 329, 6), price("item_06", 379, 4),
];

function result(lease: LeaseFacts, items = fixtureItems, prices = fixturePrices, eligibility = defaultEligibility(lease)): AnalysisResult {
  return assembleAnalysis({ sessionId: "fixture", lease, items, prices, eligibility, idealoMode: "live", generatedAt: "2026-11-27T12:00:00.000Z" });
}

const noRb = { rentPerSqm: "", size: "" };
export const fixtureResult = result(EXAMPLE_LEASE);
export const fixtureReports: Record<string, ReportView> = {
  far_above: reportView(fixtureResult, noRb),
  within: reportView(result({ ...EXAMPLE_LEASE, surchargeMonthly: 30 }), noRb),
  slightly_above: reportView(result({ ...EXAMPLE_LEASE, surchargeMonthly: 45 }), noRb),
  cannot_compare: reportView(result({ ...EXAMPLE_LEASE, surchargeMonthly: undefined, surchargeSource: "not_stated" }), noRb),
  zero_fair: reportView(result(EXAMPLE_LEASE, fixtureItems.map((i) => ({ ...i, included: false })), fixturePrices), noRb),
  estimates: reportView(
    result(EXAMPLE_LEASE, fixtureItems, [
      ...fixturePrices.slice(0, 4),
      { ...price("item_05", 350, 0), status: "fallback" },
      { ...price("item_06", 400, 0), status: "low_confidence", note: "Check this price." },
    ]),
    noRb,
  ),
};

export const fixtureFiles: FileChipView[] = [
  { name: "sofa.heic", status: "ok" },
  { name: "lease.pdf", status: "ok", message: "Only the first 30 of 41 pages are read." },
  { name: "bedroom.jpg", status: "reading" },
  { name: "video.mov", status: "error", message: "Videos aren't supported" },
];

export const fixtureReview = {
  items: reviewItems(fixtureItems),
  notCounted: notCountedItems(fixtureItems),
  categoryOptions: categoryOptions((k) => translate("en", k)),
  lease: leaseToForm(EXAMPLE_LEASE),
  questions: ELIGIBILITY_QUESTIONS,
  answers: defaultEligibility(EXAMPLE_LEASE),
};

const midStatus = { item_01: "priced", item_02: "priced", item_03: "priced", item_04: "searching", item_05: "queued", item_06: "queued" } as const;
export const fixturePricingMid: PricingRowView[] = pricingRows(fixtureItems, midStatus, Object.fromEntries(fixturePrices.map((p) => [p.itemId, p])));
export const fixturePricingDone: PricingRowView[] = pricingRows(
  fixtureItems,
  Object.fromEntries(fixturePrices.map((p) => [p.itemId, "priced" as const])),
  Object.fromEntries(fixturePrices.map((p) => [p.itemId, p])),
);

export const fixtureLetterFields = { ...defaultLetterFields(EXAMPLE_LEASE, new Date(2026, 10, 27)), landlordName: "Frau Beispiel", flatAddress: "Beispielstraße 1, 12043 Berlin", tenantName: "Max Mustermann", signature: "Max Mustermann" };
export { EXAMPLE_TEXT };
