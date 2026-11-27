import { z } from "zod";
import { AnalysisResultSchema, EligibilityAnswerSchema, ItemSchema, LeaseFactsSchema } from "../types";

// The part of the flow that is saved on the server for a session, so the website and the browser
// extension panel show the same thing (EXTENSION_SPEC §4.6). Personal letter fields are never here.

export const LeaseFormSchema = z.object({
  surcharge: z.string().max(40),
  period: z.enum(["month", "week", "day", "percent"]),
  totalRent: z.string().max(40),
  rentKind: z.enum(["cold", "warm", "unknown"]),
  size: z.string().max(40),
  start: z.string().max(40),
  /** "Have you signed the lease yet?" */
  signed: z.enum(["", "yes", "no"]).default(""),
});

export const ListingContextSchema = z.object({
  furnished: z.boolean(),
  stagingMode: z.enum(["none", "skip", "partial"]),
  stagedFileIds: z.array(z.string()),
  temporaryUse: z.boolean(),
  studentHousing: z.boolean(),
  inBerlin: z.enum(["yes", "unknown"]).default("unknown"),
});

export const SessionStateSchema = z.object({
  step: z.number().int().min(1).max(5).optional(),
  baseLease: LeaseFactsSchema.optional(),
  leaseForm: LeaseFormSchema.optional(),
  items: z.array(ItemSchema).max(200).optional(),
  eligibility: z.record(z.string(), EligibilityAnswerSchema).optional(),
  result: AnalysisResultSchema.optional(),
  scenario: z.enum(["new", "best"]).optional(),
  rentBrake: z.object({ rentPerSqm: z.string().max(40), size: z.string().max(40) }).optional(),
  notices: z.array(z.string().max(500)).max(20).optional(),
  listingContext: ListingContextSchema.optional(),
  /** which file ids the model marked staged / irrelevant, for the file chips */
  fileNotes: z.record(z.string(), z.string()).optional(),
});
export type SessionState = z.infer<typeof SessionStateSchema>;
