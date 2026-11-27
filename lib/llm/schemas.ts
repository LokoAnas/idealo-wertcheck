import { z } from "zod";
import { ItemCategorySchema, ItemSchema, LeaseFactsSchema } from "../types";

// Provider-neutral shapes for everything the LLM returns. The provider module
// (lib/llm/client.ts) turns these into a response JSON schema and validates replies with them.

/** Item as the model reports it: no id, inclusion decided in code. */
export const ExtractedItemSchema = ItemSchema.omit({ id: true, included: true, exclusionReason: true });
export type ExtractedItem = z.infer<typeof ExtractedItemSchema>;

export const ImageNoteSchema = z.object({
  fileId: z.string(),
  kind: z.enum(["room", "listing_screenshot", "contract", "label_closeup", "irrelevant", "staged"]),
  note: z.string().optional(),
});
export type ImageNote = z.infer<typeof ImageNoteSchema>;

// Mirrors Partial<LeaseFacts> (SPEC §6.2) with two additions so that code, not the model,
// normalizes the surcharge to €/month: surchargeAmount + surchargePeriod.
// surchargeMonthly/surchargeSource are derived afterwards.
const ExtractedLeaseSchema = LeaseFactsSchema.omit({
  surchargeMonthly: true,
  surchargeSource: true,
  confidence: true,
})
  .extend({
    surchargeAmount: z
      .number()
      .nonnegative()
      .describe("Numeric surcharge exactly as written (e.g. 380, 90, 15). Omit if no number is given.")
      .optional(),
    surchargePeriod: z
      .enum(["month", "week", "day", "percent"])
      .describe("Period or unit of surchargeAmount.")
      .optional(),
    confidence: z.number().min(0).max(1).optional(),
  })
  .partial();

export const FindingsSchema = z.object({
  lease: ExtractedLeaseSchema,
  items: z.array(ExtractedItemSchema),
  imageNotes: z.array(ImageNoteSchema),
});
export type Findings = z.infer<typeof FindingsSchema>;

/** One merge decision per category that has entries from several files. */
export const MergeBatchSchema = z.object({
  categories: z.array(
    z.object({
      category: ItemCategorySchema,
      groups: z
        .array(z.object({ members: z.array(z.number().int().min(0)).min(1) }))
        .describe("Each group is one physical object; members are indexes of the entries it covers."),
    }),
  ),
});
export type MergeBatch = z.infer<typeof MergeBatchSchema>;

/** Comparable products for ALL items in one call. */
export const PickBatchSchema = z.object({
  picks: z.array(
    z.object({
      itemId: z.string(),
      chosen: z
        .array(z.object({ index: z.number().int().min(0), reason: z.string() }))
        .max(3)
        .describe("Up to 3 results that are the same kind of product. Empty if none is suitable."),
    }),
  ),
});
export type PickBatch = z.infer<typeof PickBatchSchema>;
