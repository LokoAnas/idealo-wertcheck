import type { LeaseFormValues, Locale, Scenario } from "@/components/types";
import type { EligibilityValues } from "@/components/types";
import type { PriceEvent } from "../events";
import { defaultLetterFields, type Lang, type LetterFields, type LetterKind } from "../letter/template";
import type { ListingContext } from "../listing/decide";
import type { SessionState } from "../session/schema";
import type { AnalysisResult, EligibilityAnswer, EligibilityKey, InputFile, Item, ItemCategory, ItemPrice, LeaseFacts } from "../types";
import { defaultEligibility, leaseToForm } from "../view/review";
import type { ItemPricingStatus } from "../view/pricing";
import { guessCategory } from "../view/categories";

// Flow state for the five-step journey. Pure reducer: containers dispatch, effects call the API.

export type Step = 1 | 2 | 3 | 4 | 5;

export type FileEntry = {
  key: string;
  name: string;
  status: "reading" | "ok" | "error";
  message?: string;
  serverId?: string;
  kind?: InputFile["kind"];
};

/** Loading text during extraction; shown in the user's language by the container. */
export type Stage = { kind: "photos"; n: number } | { kind: "lease" } | { kind: "text" } | { kind: "merging" };

export type ExtractErrorTitle = "err.aiKey" | "err.aiSetup" | "err.busy" | "err.read";

export type Degraded = "auth" | "denied" | "unreachable" | "budget" | "not_mapped";

export type PricingState = {
  running: boolean;
  status: Record<string, ItemPricingStatus>;
  prices: Record<string, ItemPrice>;
  degraded?: Degraded;
  budget?: { used: number; budget: number; exhausted: boolean };
  error?: string;
  /** bumped on every run so containers can restart effects */
  run: number;
};

export type FlowState = {
  step: Step;
  locale: Locale;
  sessionId?: string;
  files: FileEntry[];
  text: string;
  extracting: boolean;
  stage?: Stage;
  extractError?: { titleKey?: ExtractErrorTitle; message: string };
  baseLease?: LeaseFacts;
  leaseForm: LeaseFormValues;
  items: Item[];
  notices: string[];
  eligibility: EligibilityValues;
  pricing: PricingState;
  result?: AnalysisResult;
  scenario: Scenario;
  rentBrake: { rentPerSqm: string; size: string };
  letter: { tab: Lang; kind: LetterKind; fields: LetterFields; toast?: "toast.copied" | "toast.copyFailed" | "toast.messageCopied" };
  /** from the browser extension: what the listing looked like (staging, temporary use, Berlin) */
  listingContext?: ListingContext;
  /** file id → "staged" | "irrelevant", for the file chips */
  fileNotes: Record<string, string>;
  /** staged photos and no furnishing described: the check was skipped; the user can add items by hand */
  skipped: boolean;
  /** bumped to replay the report animation */
  reportRun: number;
};

const emptyForm: LeaseFormValues = { surcharge: "", period: "month", totalRent: "", rentKind: "unknown", size: "", start: "", signed: "" };

export const emptyPricing = (): PricingState => ({ running: false, status: {}, prices: {}, run: 0 });

export function initialState(locale: Locale = "en", today: Date = new Date()): FlowState {
  return {
    step: 1,
    locale,
    files: [],
    text: "",
    extracting: false,
    leaseForm: emptyForm,
    items: [],
    notices: [],
    eligibility: defaultEligibility(),
    pricing: emptyPricing(),
    scenario: "new",
    rentBrake: { rentPerSqm: "", size: "" },
    letter: { tab: "de", kind: "message", fields: defaultLetterFields(undefined, today) },
    fileNotes: {},
    skipped: false,
    reportRun: 0,
  };
}

export type Action =
  | { type: "locale"; locale: Locale }
  | { type: "goto"; step: Step }
  | { type: "files_adding"; entries: FileEntry[] }
  | { type: "files_resolved"; keys: string[]; sessionId?: string; files: FileEntry[] }
  | { type: "files_failed"; keys: string[]; message: string }
  | { type: "file_removed"; key: string }
  | { type: "text"; text: string }
  | { type: "extract_start"; stage: Stage }
  | { type: "extract_stage"; stage: Stage }
  | { type: "extract_failed"; error: { titleKey?: ExtractErrorTitle; message: string } }
  | {
      type: "extract_ok";
      sessionId: string;
      lease: LeaseFacts;
      items: Item[];
      warnings: string[];
      context?: ListingContext;
      fileNotes?: Record<string, string>;
      skipped?: boolean;
    }
  | { type: "lease_form"; patch: Partial<LeaseFormValues> }
  | { type: "eligibility"; key: EligibilityKey; value: EligibilityAnswer }
  | { type: "item_toggle"; id: string; included: boolean }
  | { type: "item_qty"; id: string; qty: number }
  | { type: "item_category"; id: string; category: ItemCategory }
  | { type: "item_age"; id: string; years: number }
  | { type: "item_remove"; id: string }
  | { type: "item_add"; label: string }
  | { type: "pricing_start" }
  | { type: "price_event"; event: PriceEvent }
  | { type: "pricing_failed"; message: string }
  | { type: "result"; result: AnalysisResult }
  | { type: "scenario"; scenario: Scenario }
  | { type: "rent_brake"; patch: Partial<{ rentPerSqm: string; size: string }> }
  | { type: "letter_tab"; tab: Lang }
  | { type: "letter_field"; key: keyof LetterFields; value: string }
  | { type: "letter_toast"; message?: "toast.copied" | "toast.copyFailed" | "toast.messageCopied" }
  | { type: "letter_kind"; kind: LetterKind }
  | { type: "open_letter"; kind: LetterKind }
  | { type: "manual_items" }
  | { type: "hydrate"; state: Partial<FlowState> }
  | { type: "reset"; locale: Locale };

const mapItem = (items: Item[], id: string, f: (i: Item) => Item) => items.map((i) => (i.id === id ? f(i) : i));

function nextItemId(items: Item[]): string {
  const max = items.reduce((m, i) => Math.max(m, Number(i.id.match(/(\d+)$/)?.[1] ?? 0)), 0);
  return `item_${String(max + 1).padStart(2, "0")}`;
}

/** Eligibility defaults. For a listing: Berlin from the text (else ask), temporary use "not sure" when the wording hints at it. */
function eligibilityFor(lease: LeaseFacts, context?: ListingContext): EligibilityValues {
  const base = defaultEligibility(lease);
  if (!context) return base;
  base.inBerlin = context.inBerlin;
  base.temporaryUse = "unknown"; // preselected "Not sure"; the caveat is shown either way
  return base;
}

export function reducer(s: FlowState, a: Action): FlowState {
  switch (a.type) {
    case "locale":
      return { ...s, locale: a.locale };
    case "goto":
      return { ...s, step: a.step, reportRun: a.step === 4 ? s.reportRun + 1 : s.reportRun };

    // ── step 1
    case "files_adding":
      return { ...s, files: [...s.files, ...a.entries], extractError: undefined };
    case "files_resolved": {
      // replace the "reading" placeholders with what the server accepted or rejected
      const kept = s.files.filter((f) => !a.keys.includes(f.key));
      return { ...s, sessionId: a.sessionId ?? s.sessionId, files: [...kept, ...a.files] };
    }
    case "files_failed":
      return {
        ...s,
        files: s.files.map((f) => (a.keys.includes(f.key) ? { ...f, status: "error", message: a.message } : f)),
      };
    case "file_removed":
      return { ...s, files: s.files.filter((f) => f.key !== a.key) };
    case "text":
      return { ...s, text: a.text, extractError: undefined };
    case "extract_start":
      return { ...s, extracting: true, stage: a.stage, extractError: undefined };
    case "extract_stage":
      return s.extracting ? { ...s, stage: a.stage } : s;
    case "extract_failed":
      return { ...s, extracting: false, stage: undefined, extractError: a.error };
    case "extract_ok":
      return {
        ...s,
        extracting: false,
        stage: undefined,
        step: 2,
        sessionId: a.sessionId,
        baseLease: a.lease,
        leaseForm: leaseToForm(a.lease),
        items: a.items,
        notices: a.warnings,
        eligibility: eligibilityFor(a.lease, a.context),
        listingContext: a.context,
        fileNotes: a.fileNotes ?? {},
        skipped: Boolean(a.skipped),
        letter: { ...s.letter, fields: { ...s.letter.fields, leaseStart: defaultLetterFields(a.lease).leaseStart } },
        pricing: emptyPricing(),
        result: undefined,
        rentBrake: { rentPerSqm: "", size: a.lease.sizeSqm ? String(a.lease.sizeSqm) : "" },
      };

    // ── step 2
    case "lease_form":
      return { ...s, leaseForm: { ...s.leaseForm, ...a.patch } };
    case "eligibility":
      return { ...s, eligibility: { ...s.eligibility, [a.key]: a.value } };
    case "item_toggle":
      return { ...s, items: mapItem(s.items, a.id, (i) => ({ ...i, included: a.included })) };
    case "item_qty":
      return { ...s, items: mapItem(s.items, a.id, (i) => ({ ...i, quantity: Math.max(1, Math.round(a.qty)) })) };
    case "item_category":
      return {
        ...s,
        items: mapItem(s.items, a.id, (i) => {
          if (a.category === "fitted_kitchen") return { ...i, category: a.category, included: false, exclusionReason: "fitted_kitchen" };
          const { exclusionReason: _drop, ...rest } = i;
          const wasKitchen = i.exclusionReason === "fitted_kitchen";
          return { ...rest, category: a.category, included: wasKitchen ? true : i.included };
        }),
      };
    case "item_age":
      return {
        ...s,
        items: mapItem(s.items, a.id, (i) => ({ ...i, ageYears: Math.max(0, a.years), ageSource: "user_entered" })),
      };
    case "item_remove":
      return { ...s, items: s.items.filter((i) => i.id !== a.id) };
    case "item_add": {
      const item: Item = {
        id: nextItemId(s.items),
        category: guessCategory(a.label),
        label: a.label,
        attributes: {},
        quantity: 1,
        condition: "unknown",
        ageSource: "default",
        evidence: [],
        confidence: 1,
        included: true,
        isBuiltIn: false,
      };
      if (item.category === "fitted_kitchen") {
        item.included = false;
        item.exclusionReason = "fitted_kitchen";
      }
      return { ...s, items: [...s.items, item] };
    }

    // ── step 3
    case "pricing_start":
      return {
        ...s,
        step: 3,
        result: undefined,
        pricing: {
          running: true,
          run: s.pricing.run + 1,
          prices: {},
          status: Object.fromEntries(s.items.filter((i) => i.included).map((i) => [i.id, "queued" as const])),
        },
      };
    case "price_event":
      return applyPriceEvent(s, a.event);
    case "pricing_failed":
      return { ...s, pricing: { ...s.pricing, running: false, error: a.message } };

    // ── step 4/5
    case "result":
      return { ...s, result: a.result };
    case "scenario":
      return { ...s, scenario: a.scenario };
    case "rent_brake":
      return { ...s, rentBrake: { ...s.rentBrake, ...a.patch } };
    case "letter_tab":
      return { ...s, letter: { ...s.letter, tab: a.tab } };
    case "letter_field":
      return { ...s, letter: { ...s.letter, fields: { ...s.letter.fields, [a.key]: a.value } } };
    case "letter_toast":
      return { ...s, letter: { ...s.letter, toast: a.message } };
    case "letter_kind":
      return { ...s, letter: { ...s.letter, kind: a.kind } };
    case "open_letter":
      return { ...s, step: 5, letter: { ...s.letter, kind: a.kind, toast: undefined } };
    case "manual_items":
      // "Check anyway with my own item list" after staged photos: an empty list the user fills in
      return { ...s, skipped: false, step: 2 };

    case "hydrate":
      return { ...s, ...a.state, leaseForm: a.state.leaseForm ? { ...emptyForm, ...a.state.leaseForm } : s.leaseForm };
    case "reset":
      return initialState(a.locale);
  }
}

function applyPriceEvent(s: FlowState, e: PriceEvent): FlowState {
  const p = s.pricing;
  switch (e.type) {
    case "item_started":
      return { ...s, pricing: { ...p, status: { ...p.status, [e.itemId]: "searching" } } };
    case "item_priced":
      return {
        ...s,
        pricing: {
          ...p,
          status: { ...p.status, [e.itemId]: "priced" },
          prices: { ...p.prices, [e.itemId]: e.price },
        },
      };
    case "item_failed":
      return { ...s, pricing: { ...p, status: { ...p.status, [e.itemId]: "failed" } } };
    case "budget_warning":
      return { ...s, pricing: { ...p, budget: { used: e.used, budget: e.budget, exhausted: e.exhausted } } };
    case "degraded":
      return { ...s, pricing: { ...p, degraded: e.reason } };
    case "done":
      return { ...s, result: e.result, pricing: { ...p, running: false } };
    case "error":
      return { ...s, pricing: { ...p, running: false, error: e.message } };
  }
}

/** The non-sensitive subset kept in sessionStorage (SPEC §11 #36). */
export type Snapshot = Pick<
  FlowState,
  "step" | "sessionId" | "baseLease" | "leaseForm" | "items" | "eligibility" | "result" | "scenario" | "rentBrake" | "locale"
> &
  Partial<Pick<FlowState, "notices" | "listingContext" | "fileNotes" | "skipped">>;

export function toSnapshot(s: FlowState): Snapshot {
  return {
    // pricing in flight cannot be resumed: fall back to review
    step: s.step === 3 && !s.result ? 2 : s.step,
    sessionId: s.sessionId,
    baseLease: s.baseLease,
    leaseForm: s.leaseForm,
    items: s.items,
    eligibility: s.eligibility,
    result: s.result,
    scenario: s.scenario,
    rentBrake: s.rentBrake,
    locale: s.locale,
    notices: s.notices,
    listingContext: s.listingContext,
    fileNotes: s.fileNotes,
    skipped: s.skipped,
  };
}

/** What is saved on the server for a session (website and panel share it). No letter fields. */
export function toSavedState(s: FlowState): SessionState {
  const snap = toSnapshot(s);
  return {
    step: snap.step,
    baseLease: snap.baseLease,
    leaseForm: snap.leaseForm,
    items: snap.items,
    eligibility: snap.eligibility,
    result: snap.result,
    scenario: snap.scenario,
    rentBrake: snap.rentBrake,
    notices: snap.notices,
    listingContext: snap.listingContext,
    fileNotes: snap.fileNotes,
  };
}

/** Saved server state → the parts of FlowState it fills in. Older saves lack newer form fields. */
export function fromSavedState(saved: SessionState): Partial<FlowState> {
  const out: Partial<FlowState> = {};
  if (saved.baseLease) out.baseLease = saved.baseLease;
  if (saved.leaseForm) out.leaseForm = { ...emptyForm, ...saved.leaseForm };
  if (saved.items) out.items = saved.items;
  if (saved.eligibility) out.eligibility = { ...defaultEligibility(), ...saved.eligibility } as EligibilityValues;
  if (saved.result) out.result = saved.result;
  if (saved.scenario) out.scenario = saved.scenario;
  if (saved.rentBrake) out.rentBrake = saved.rentBrake;
  if (saved.notices) out.notices = saved.notices;
  if (saved.listingContext) out.listingContext = saved.listingContext;
  if (saved.fileNotes) out.fileNotes = saved.fileNotes;
  // where to resume: the result if there is one, else the review; pricing in flight can't be resumed
  out.step = saved.result ? Math.min(saved.step ?? 4, 4) as Step : saved.items?.length ? 2 : 1;
  if (saved.step === 5 && saved.result) out.step = 4;
  return out;
}

/** Only restore a snapshot that can render its step. */
export function restorable(snap: Partial<Snapshot> | undefined): snap is Snapshot {
  if (!snap || !snap.step || snap.step < 2) return false;
  if (!snap.items?.length || !snap.baseLease) return false;
  if (snap.step >= 4 && !snap.result) return false;
  return true;
}
