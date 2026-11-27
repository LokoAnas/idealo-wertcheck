import type { ExtractedItem } from "./llm/schemas";
import type { LeaseFacts } from "./types";

// SPEC §13. `LoadExampleButton` loads this text-only case.
export const EXAMPLE_TEXT = `Furnished 1-room flat, Berlin-Neukölln, 40 m². Rent €1,250/month cold,
of which €380/month furniture surcharge. Lease start 1 Dec 2026, open-ended.
Furniture: grey 3-seater fabric sofa; double bed 140x200 with mattress;
white 2-door wardrobe; dining table with 2 chairs; fridge-freezer;
washing machine. Fitted kitchen with stove and sink.`;

/** What extraction should produce for EXAMPLE_TEXT. Used by the offline script, not by the app. */
export const EXAMPLE_LEASE: LeaseFacts = {
  totalRentMonthly: 1250,
  rentKind: "cold",
  surchargeMonthly: 380,
  surchargeSource: "stated_in_document",
  surchargeOriginal: "€380/month furniture surcharge",
  sizeSqm: 40,
  district: "Neukölln",
  leaseStart: "2026-12-01",
  fittedKitchenMentioned: true,
  confidence: 0.95,
};

const ev = [{ fileId: "pasted" }];
const base = { condition: "unknown", ageSource: "default", evidence: ev, confidence: 0.9, isBuiltIn: false, quantity: 1 } as const;

export const EXAMPLE_ITEMS: ExtractedItem[] = [
  { ...base, category: "sofa", label: "3-seater fabric sofa, grey", attributes: { size: "3-seater", material: "fabric", color: "grey" } },
  { ...base, category: "bed_frame", label: "Double bed 140x200 + mattress", attributes: { size: "140x200" } },
  { ...base, category: "wardrobe", label: "2-door wardrobe, white", attributes: { size: "2-door", color: "white" } },
  { ...base, category: "dining_table", label: "Dining table + 2 chairs", attributes: {} },
  { ...base, category: "fridge", label: "Fridge-freezer", attributes: {} },
  { ...base, category: "washing_machine", label: "Washing machine", attributes: {} },
  { ...base, category: "fitted_kitchen", label: "Fitted kitchen (stove, sink)", attributes: {}, isBuiltIn: true },
];
