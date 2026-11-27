import type { AnalysisResult, ItemPrice } from "./types";

// SSE events streamed by /api/price (SPEC §8). `degraded` is additive (SPEC §11 #31):
// idealo wasn't usable, so saved data is used and the UI shows a notice.
export type PriceEvent =
  | { type: "item_started"; itemId: string; label: string }
  | { type: "item_priced"; itemId: string; price: ItemPrice }
  | { type: "item_failed"; itemId: string; error: string }
  | { type: "budget_warning"; used: number; budget: number; exhausted: boolean }
  | { type: "degraded"; reason: "auth" | "denied" | "unreachable" | "budget" | "not_mapped" }
  | { type: "done"; result: AnalysisResult }
  /** Terminal failure of the whole run (additive to SPEC §8). The stream closes after it. */
  | { type: "error"; code: string; message: string };
