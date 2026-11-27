import type { AgeSource, Condition, EligibilityAnswer, EligibilityKey, ItemCategory, Verdict } from "@/lib/types";
import type { Key } from "@/lib/i18n/en";
import type { LetterFields, Lang } from "@/lib/letter/template";

// View-model types: the props contract between containers and presentational components.
// Presentational components only render these. No fetching, no business logic, no SPEC calc.
// When a new design export arrives, replace the components and keep these types.

export type StatusState = "live" | "warn" | "replay" | "offline" | "noai";
export type Locale = "en" | "de";
export type Scenario = "new" | "best";

export type IconName =
  | "check" | "x" | "alert" | "info" | "help" | "okcircle" | "arrow" | "plus" | "minus" | "chev"
  | "file" | "camera" | "upload" | "copy" | "print" | "sun" | "moon"
  | "sofa" | "bed" | "wardrobe" | "table" | "fridge" | "washer" | "kitchen";

export type BannerTone = "info" | "error";
export type BannerView = { tone: BannerTone; title?: string; message: string; actionLabel?: string };

// ── step 1 ───────────────────────────────────────────────────────────────────
export type FileChipView = { name: string; status: "reading" | "ok" | "error"; message?: string };

// ── step 2 ───────────────────────────────────────────────────────────────────
export type ReviewItemView = {
  id: string;
  label: string;
  icon: IconName;
  category: ItemCategory;
  qty: number;
  included: boolean;
  condition: Condition;
  ageYears: number;
  ageSource: AgeSource;
  /** low-confidence detection: the row shows "Please check" */
  lowConfidence: boolean;
};

/** Why an item isn't counted; the text comes from the language files. */
export type NotCountedReason = "fitted_kitchen" | "fixture" | "user";
export type NotCountedView = { id: string; label: string; reason: NotCountedReason };

export type SurchargePeriod = "month" | "week" | "day" | "percent";
export type LeaseFormValues = {
  surcharge: string;
  period: SurchargePeriod;
  totalRent: string;
  rentKind: "cold" | "warm" | "unknown";
  size: string;
  start: string; // DD.MM.YYYY
  /** "Have you signed the lease yet?" Unanswered counts as not yet. */
  signed: "" | "yes" | "no";
};
export type HintKey = Extract<Key, `hint.${string}`>;
export type LeaseFormHints = { surcharge?: HintKey; start?: HintKey };

export type EligibilityValues = Record<EligibilityKey, EligibilityAnswer>;
export type CategoryOption = { value: ItemCategory; label: string };

// ── step 3 ───────────────────────────────────────────────────────────────────
export type PricingRowStatus = "queued" | "searching" | "done" | "estimate" | "failed";
export type PricingRowView = {
  id: string;
  label: string;
  status: PricingRowStatus;
  /** number of comparable products behind the price */
  matches?: number;
  price?: number;
};

// ── step 4 ───────────────────────────────────────────────────────────────────
export type ReportItemView = {
  id: string;
  name: string;
  included: boolean;
  notCountedReason?: NotCountedReason;
  qty: number;
  ageYears: number;
  ageSource: AgeSource;
  newPrice: number | null;
  /** idealo = from idealo; estimate = grey fallback; manual = typed by the user */
  priceKind: "idealo" | "estimate" | "manual";
  /** engine note such as "Check this price." (English; components translate it) */
  note?: string;
  url?: string;
  /** name of the first comparable product and how many idealo products back the price */
  productName?: string;
  comparables: number;
  valueNew: number;
  valueBest: number;
  edited: boolean;
};

export type ReportTotals = {
  newPrice: number;
  valueNew: number;
  valueBest: number;
  fairNew: number;
  fairBest: number;
};

export type RentBrakeView = {
  /** false hides the panel's inputs: warm rent without a known cold rent */
  available: boolean;
  fair: number;
  rentPerSqm: string;
  size: string;
  allowed: number | null;
};

/** For the printed snapshot and the copied summary. */
export type ReportSnapshot = {
  /** when the prices were looked up (ISO) */
  generatedAt: string;
  /** false: saved idealo prices, not a live lookup */
  live: boolean;
  answers: { key: EligibilityKey; answer: EligibilityAnswer }[];
};

/** What the main button on the result does. Before signing: ask. After signing: the formal letter. */
export type PrimaryAction = "message" | "letter";

export type ReportView = {
  snapshot: ReportSnapshot;
  signed: "" | "yes" | "no";
  primaryAction: PrimaryAction;
  verdict: Verdict;
  charged: number | null;
  fairNew: number;
  fairBest: number;
  overNew: number | null;
  overBest: number | null;
  /** fair maximum is €0 but a surcharge is charged (SPEC §5.1) */
  noSurchargeJustified: boolean;
  items: ReportItemView[];
  totals: ReportTotals;
  warnings: string[];
  caveats: string[];
  rentBrake: RentBrakeView;
};

// ── step 5 ───────────────────────────────────────────────────────────────────
export type { LetterFields, Lang };
