import type {
  EligibilityValues,
  LeaseFormHints,
  LeaseFormValues,
  NotCountedView,
  ReviewItemView,
} from "@/components/types";
import { resolveAge } from "../calc/age";
import { normalizeSurcharge } from "../calc/normalize";
import { deToIso, isoToDe, parseNumberInput } from "../format";
import { ELIGIBILITY_KEYS, type EligibilityKey, type Item, type LeaseFacts } from "../types";
import { categoryIcon } from "./categories";

const SYSTEM_EXCLUDED = new Set(["fitted_kitchen", "fixture"]);

/** Rows for the review list: everything except items the system excluded. */
export function reviewItems(items: Item[]): ReviewItemView[] {
  return items
    .filter((i) => !SYSTEM_EXCLUDED.has(i.exclusionReason ?? ""))
    .map((i) => {
      const age = resolveAge(i);
      return {
        id: i.id,
        label: i.label,
        icon: categoryIcon(i.category),
        category: i.category,
        qty: i.quantity,
        included: i.included,
        condition: i.condition,
        ageYears: age.ageYears,
        ageSource: age.ageSource,
        lowConfidence: i.confidence < 0.6,
      };
    });
}

export function notCountedItems(items: Item[]): NotCountedView[] {
  return items
    .filter((i) => SYSTEM_EXCLUDED.has(i.exclusionReason ?? ""))
    .map((i) => ({
      id: i.id,
      label: i.label,
      reason: i.exclusionReason === "fitted_kitchen" ? ("fitted_kitchen" as const) : ("fixture" as const),
    }));
}

/** Question order on the review screen; the wording lives in the language files (elig.<key>). */
export const ELIGIBILITY_QUESTIONS: EligibilityKey[] = [...ELIGIBILITY_KEYS];

export function defaultEligibility(lease?: Pick<LeaseFacts, "temporaryUseHint" | "district">): EligibilityValues {
  const base = Object.fromEntries(ELIGIBILITY_KEYS.map((k) => [k, "unknown"])) as EligibilityValues;
  // The Möbliert-Check is built for Berlin: assume yes, the user can change it.
  base.inBerlin = "yes";
  if (lease?.temporaryUseHint) base.temporaryUse = "yes";
  return base;
}

// ── lease form ↔ LeaseFacts ──────────────────────────────────────────────────

const numText = (n: number | undefined) => (n === undefined ? "" : String(n));

export function leaseToForm(lease: LeaseFacts): LeaseFormValues {
  return {
    surcharge: numText(lease.surchargeMonthly === undefined ? undefined : Math.round(lease.surchargeMonthly * 100) / 100),
    period: "month",
    totalRent: numText(lease.totalRentMonthly),
    rentKind: lease.rentKind ?? "unknown",
    size: numText(lease.sizeSqm),
    start: isoToDe(lease.leaseStart),
    signed: "",
  };
}

/** Turn what the user typed back into LeaseFacts. Typed values are marked user_entered. */
export function applyLeaseForm(
  form: LeaseFormValues,
  base: LeaseFacts,
): { lease: LeaseFacts; hints: LeaseFormHints } {
  const hints: LeaseFormHints = {};
  const totalRent = parseNumberInput(form.totalRent);
  const size = parseNumberInput(form.size);
  const amount = parseNumberInput(form.surcharge);

  let surchargeMonthly: number | undefined;
  if (amount !== undefined) {
    const n = normalizeSurcharge({
      amount,
      period: form.period,
      baseRent: form.rentKind === "cold" ? totalRent : undefined,
    });
    if (n.monthly !== undefined) surchargeMonthly = n.monthly;
    else hints.surcharge = "hint.pctNeedsRent";
  } else if (form.surcharge.trim()) {
    hints.surcharge = "hint.number";
  }

  let leaseStart = base.leaseStart;
  if (form.start.trim()) {
    const iso = deToIso(form.start);
    if (iso) leaseStart = iso;
    else hints.start = "hint.date";
  } else {
    leaseStart = undefined;
  }

  const unchanged =
    surchargeMonthly !== undefined &&
    base.surchargeMonthly !== undefined &&
    Math.abs(surchargeMonthly - base.surchargeMonthly) < 0.005;

  const lease: LeaseFacts = {
    ...base,
    totalRentMonthly: totalRent,
    rentKind: form.rentKind,
    sizeSqm: size !== undefined && size > 0 ? size : undefined,
    leaseStart,
    surchargeMonthly,
    surchargeSource:
      surchargeMonthly === undefined
        ? "not_stated"
        : unchanged && base.surchargeSource === "stated_in_document"
          ? "stated_in_document"
          : "user_entered",
  };
  return { lease, hints };
}
