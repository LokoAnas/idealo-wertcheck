"use client";
import { useEffect, useMemo, type Dispatch } from "react";
import { useI18n } from "@/components/i18n";
import { PricingScreen } from "@/components/PricingScreen";
import type { BannerView } from "@/components/types";
import type { Action, FlowState } from "@/lib/flow/state";
import { pricingRows } from "@/lib/view/pricing";

const ADVANCE_MS = 1300;

export function PricingContainer({ state, dispatch, onRetry }: { state: FlowState; dispatch: Dispatch<Action>; onRetry: () => void }) {
  const { t, dyn } = useI18n();
  const { pricing, items, result } = state;
  const rows = useMemo(() => pricingRows(items, pricing.status, pricing.prices), [items, pricing.status, pricing.prices]);

  const finished = !pricing.running && Boolean(result);
  const clean = rows.every((r) => r.status === "done");

  // Everything priced from idealo: move on after a beat, so the last row is seen.
  useEffect(() => {
    if (!finished || !clean) return;
    const t = setTimeout(() => dispatch({ type: "goto", step: 4 }), ADVANCE_MS);
    return () => clearTimeout(t);
  }, [finished, clean, dispatch]);

  let banner: BannerView | undefined;
  if (pricing.error) banner = { tone: "error", title: t("pricing.stopped"), message: dyn(pricing.error), actionLabel: t("err.retry") };
  else if (pricing.degraded) banner = { tone: "info", message: t(`pricing.degraded.${pricing.degraded}`) };
  else if (pricing.budget && !pricing.budget.exhausted) {
    banner = { tone: "info", message: t("pricing.budgetUsed", { used: pricing.budget.used, budget: pricing.budget.budget }) };
  }

  return (
    <PricingScreen
      rows={rows}
      banner={banner}
      onRetry={onRetry}
      onContinue={finished && !clean ? () => dispatch({ type: "goto", step: 4 }) : undefined}
    />
  );
}
