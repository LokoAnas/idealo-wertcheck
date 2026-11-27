import type { ItemCategory } from "../types";

/** One adapted search hit (SPEC §7.3). productRef is opaque and short-lived: never persisted. */
export type SearchResult = {
  name: string;
  price: number; // EUR, lowest current offer
  url?: string;
  productRef?: string;
  category?: string;
  /** idealo `nameDelta`: the variant, e.g. colour ("hellgrau")  */
  variant?: string;
};

export type SearchSource = "live" | "cache" | "fixture" | "fixture_nearest" | "none";

export type SearchOutcome = {
  results: SearchResult[];
  source: SearchSource;
  /** Set when a live call was wanted but we degraded to saved data. Shown to the user. */
  degradedReason?: "auth" | "denied" | "unreachable" | "budget" | "not_mapped";
};

export type SearchHint = { category: ItemCategory };
