import { z } from "zod";

// Data model: SPEC §5. Every LLM output, API input and idealo response is validated with these.

export const ItemCategorySchema = z.enum([
  "sofa", "armchair", "bed_frame", "mattress", "wardrobe", "dresser",
  "nightstand", "dining_table", "chair", "desk", "office_chair",
  "shelf", "tv_stand", "coffee_table", "rug", "lamp", "curtains", "mirror",
  "fridge", "freezer", "washing_machine", "dryer", "dishwasher",
  "microwave", "coffee_machine", "tv", "kitchenware_set", "bedding_set",
  "fitted_kitchen", "built_in_wardrobe", "bathroom_cabinet", "other",
]);
export type ItemCategory = z.infer<typeof ItemCategorySchema>;

export const AgeSourceSchema = z.enum([
  "landlord_stated", "label_date", "model_release_year",
  "condition_estimate", "user_entered", "default",
]);
export type AgeSource = z.infer<typeof AgeSourceSchema>;

export const ConditionSchema = z.enum(["new", "good", "worn", "damaged", "unknown"]);
export type Condition = z.infer<typeof ConditionSchema>;

export const InputFileSchema = z.object({
  id: z.string(),
  kind: z.enum(["image", "pdf", "docx", "text"]),
  originalName: z.string(),
  mimeType: z.string(),
  bytes: z.number().optional(),
  // images: normalized JPEG base64; pdf: base64; docx/text: extracted text
  payload: z.string(),
  warnings: z.array(z.string()),
});
export type InputFile = z.infer<typeof InputFileSchema>;

export const LeaseFactsSchema = z.object({
  totalRentMonthly: z.number().nonnegative().optional(),
  rentKind: z.enum(["cold", "warm", "unknown"]).optional(),
  surchargeMonthly: z.number().nonnegative().optional(), // normalized to €/month
  surchargeSource: z.enum(["stated_in_document", "user_entered", "not_stated"]),
  surchargeOriginal: z.string().optional(),
  sizeSqm: z.number().positive().optional(),
  district: z.string().optional(), // never the full street address
  leaseStart: z.string().optional(), // ISO date
  temporaryUseHint: z.boolean().optional(),
  fittedKitchenMentioned: z.boolean().optional(),
  confidence: z.number().min(0).max(1),
});
export type LeaseFacts = z.infer<typeof LeaseFactsSchema>;

export const ItemAttributesSchema = z.object({
  size: z.string().optional(),
  material: z.string().optional(),
  color: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  style: z.string().optional(),
});
export type ItemAttributes = z.infer<typeof ItemAttributesSchema>;

export const ItemSchema = z.object({
  id: z.string(),
  category: ItemCategorySchema,
  label: z.string(),
  attributes: ItemAttributesSchema,
  quantity: z.number().int().min(1),
  condition: ConditionSchema,
  ageYears: z.number().min(0).optional(),
  ageSource: AgeSourceSchema,
  evidence: z.array(z.object({ fileId: z.string(), note: z.string().optional() })),
  confidence: z.number().min(0).max(1),
  included: z.boolean(),
  exclusionReason: z.enum(["fitted_kitchen", "fixture", "user_removed"]).optional(),
  isBuiltIn: z.boolean(),
});
export type Item = z.infer<typeof ItemSchema>;

export const PriceMatchSchema = z.object({
  productName: z.string(),
  price: z.number().nonnegative(), // lowest current offer, EUR
  url: z.string().optional(),
  // productRef is short-lived: it is never part of this persisted shape
  productRefFetchedAt: z.string(),
});
export type PriceMatch = z.infer<typeof PriceMatchSchema>;

export const ItemPriceSchema = z.object({
  itemId: z.string(),
  status: z.enum(["matched", "low_confidence", "fallback", "failed", "manual"]),
  newPriceEach: z.number().nonnegative().optional(),
  matches: z.array(PriceMatchSchema),
  queryUsed: z.string(),
  note: z.string().optional(),
});
export type ItemPrice = z.infer<typeof ItemPriceSchema>;

export const ScenarioSchema = z.object({
  itemsValue: z.number(),
  fairMonthlyMax: z.number(),
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const VerdictSchema = z.enum([
  "within", "slightly_above", "well_above", "far_above", "cannot_compare",
]);
export type Verdict = z.infer<typeof VerdictSchema>;

export const EligibilityAnswerSchema = z.enum(["yes", "no", "unknown"]);
export type EligibilityAnswer = z.infer<typeof EligibilityAnswerSchema>;

/** Keys used by EligibilityQuestions (SPEC §2.4). */
export const ELIGIBILITY_KEYS = [
  "inBerlin", "temporaryUse", "roomInLandlordFlat", "newBuild", "modernised",
] as const;
export type EligibilityKey = (typeof ELIGIBILITY_KEYS)[number];
export type Eligibility = Partial<Record<EligibilityKey, EligibilityAnswer>>;

export const AnalysisResultSchema = z.object({
  sessionId: z.string(),
  lease: LeaseFactsSchema,
  items: z.array(ItemSchema),
  prices: z.array(ItemPriceSchema),
  scenarios: z.object({ allNew: ScenarioSchema, bestEstimate: ScenarioSchema }),
  charged: z.number().optional(),
  ratioAllNew: z.number().optional(),
  overpaymentMonthlyAllNew: z.number().optional(),
  overpaymentYearlyAllNew: z.number().optional(),
  verdict: VerdictSchema,
  eligibility: z.record(z.string(), EligibilityAnswerSchema),
  caveats: z.array(z.string()),
  warnings: z.array(z.string()),
  generatedAt: z.string(),
  idealoMode: z.enum(["live", "replay", "record"]),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;
