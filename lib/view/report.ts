import type { ReportItemView, ReportView } from "@/components/types";
import type { ItemEdit } from "@/components/ItemPriceTable";
import { resolveAge } from "../calc/age";
import { valueLines } from "../calc/berlin";
import { allowedColdRent } from "../calc/rentBrake";
import { parseNumberInput } from "../format";
import { ELIGIBILITY_KEYS, type AnalysisResult, type Item, type ItemPrice } from "../types";

export function reportView(
  result: AnalysisResult,
  rb: { rentPerSqm: string; size: string },
  opts: { signed?: "" | "yes" | "no" } = {},
): ReportView {
  const { items, prices, scenarios, lease } = result;
  const priceById = new Map(prices.map((p) => [p.itemId, p]));
  const valueNew = new Map(valueLines(items, prices, "allNew").map((l) => [l.item.id, l.value]));
  const valueBest = new Map(valueLines(items, prices, "bestEstimate").map((l) => [l.item.id, l.value]));

  const rows: ReportItemView[] = items.map((it) => rowFor(it, priceById.get(it.id), valueNew, valueBest));

  const charged = result.charged ?? null;
  const fairNew = scenarios.allNew.fairMonthlyMax;
  const fairBest = scenarios.bestEstimate.fairMonthlyMax;
  const counted = rows.filter((r) => r.included && r.newPrice != null);
  const sizeText = rb.size || (lease.sizeSqm ? String(lease.sizeSqm) : "");

  const signed = opts.signed ?? "";
  return {
    signed,
    // Unanswered counts as "not signed yet": ask first. The formal letter is the main action only after signing.
    primaryAction: signed === "yes" ? "letter" : "message",
    snapshot: {
      generatedAt: result.generatedAt,
      live: result.idealoMode !== "replay",
      answers: ELIGIBILITY_KEYS.flatMap((key) => {
        const answer = result.eligibility[key];
        return answer ? [{ key, answer }] : [];
      }),
    },
    verdict: result.verdict,
    charged,
    fairNew,
    fairBest,
    overNew: result.overpaymentMonthlyAllNew ?? null,
    overBest: charged == null ? null : Math.max(0, charged - fairBest),
    noSurchargeJustified: fairNew <= 0 && (charged ?? 0) > 0,
    items: rows,
    totals: {
      newPrice: counted.reduce((s, r) => s + r.newPrice! * r.qty, 0),
      valueNew: scenarios.allNew.itemsValue,
      valueBest: scenarios.bestEstimate.itemsValue,
      fairNew,
      fairBest,
    },
    warnings: result.warnings,
    caveats: result.caveats,
    rentBrake: {
      available: lease.rentKind !== "warm",
      fair: fairNew,
      rentPerSqm: rb.rentPerSqm,
      size: sizeText,
      allowed:
        allowedColdRent(parseNumberInput(rb.rentPerSqm) ?? 0, parseNumberInput(sizeText) ?? 0, fairNew) ?? null,
    },
  };
}

function rowFor(
  it: Item,
  price: ItemPrice | undefined,
  valueNew: Map<string, number>,
  valueBest: Map<string, number>,
): ReportItemView {
  const age = resolveAge(it);
  const common = {
    id: it.id,
    name: it.label,
    qty: it.quantity,
    ageYears: age.ageYears,
    ageSource: age.ageSource,
  };

  if (!it.included) {
    const reason =
      it.exclusionReason === "fitted_kitchen" ? "fitted_kitchen" : it.exclusionReason === "fixture" ? "fixture" : "user";
    return { ...common, included: false, notCountedReason: reason as ReportItemView["notCountedReason"], newPrice: null, priceKind: "idealo", comparables: 0, valueNew: 0, valueBest: 0, edited: false };
  }

  const kind = price?.status === "fallback" ? "estimate" : price?.status === "manual" ? "manual" : "idealo";
  return {
    ...common,
    included: true,
    newPrice: price?.newPriceEach ?? null,
    priceKind: kind,
    note: price?.status === "low_confidence" ? price.note : price?.newPriceEach === undefined ? "Couldn’t be priced, not counted." : undefined,
    url: price?.matches[0]?.url,
    productName: price?.matches[0]?.productName,
    comparables: price?.matches.length ?? 0,
    valueNew: valueNew.get(it.id) ?? 0,
    valueBest: valueBest.get(it.id) ?? 0,
    edited: price?.status === "manual" || it.ageSource === "user_entered",
  };
}

/** Apply a user edit from the report. Edited values carry their own markers (SPEC §11 #32). */
export function applyItemEdit(result: AnalysisResult, id: string, edit: ItemEdit): AnalysisResult {
  return {
    ...result,
    items: result.items.map((i) =>
      i.id === id && edit.ageYears !== undefined
        ? { ...i, ageYears: Math.max(0, edit.ageYears), ageSource: "user_entered" as const }
        : i,
    ),
    prices: result.prices.map((p) =>
      p.itemId === id && edit.newPrice !== undefined
        ? { ...p, status: "manual" as const, newPriceEach: Math.max(0, edit.newPrice), matches: [], note: undefined }
        : p,
    ),
  };
}
