"use client";
import { useMemo, type Dispatch } from "react";
import { ReviewScreen } from "@/components/ReviewScreen";
import type { Action, FlowState } from "@/lib/flow/state";
import { useI18n } from "@/components/i18n";
import { categoryOptions } from "@/lib/view/categories";
import { ELIGIBILITY_QUESTIONS, applyLeaseForm, notCountedItems, reviewItems } from "@/lib/view/review";

export function ReviewContainer({ state, dispatch, onPrice }: { state: FlowState; dispatch: Dispatch<Action>; onPrice: () => void }) {
  const { t, locale } = useI18n();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const options = useMemo(() => categoryOptions(t), [locale]);
  const rows = useMemo(() => reviewItems(state.items), [state.items]);
  const notCounted = useMemo(() => notCountedItems(state.items), [state.items]);
  const hints = useMemo(
    () => (state.baseLease ? applyLeaseForm(state.leaseForm, state.baseLease).hints : {}),
    [state.leaseForm, state.baseLease],
  );

  return (
    <ReviewScreen
      items={rows}
      categoryOptions={options}
      notCounted={notCounted}
      lease={state.leaseForm}
      leaseHints={hints}
      questions={ELIGIBILITY_QUESTIONS}
      answers={state.eligibility}
      notices={state.notices}
      canPrice={state.items.some((i) => i.included)}
      onToggle={(id, included) => dispatch({ type: "item_toggle", id, included })}
      onQty={(id, qty) => dispatch({ type: "item_qty", id, qty })}
      onCategory={(id, category) => dispatch({ type: "item_category", id, category })}
      onAge={(id, years) => dispatch({ type: "item_age", id, years })}
      onRemove={(id) => dispatch({ type: "item_remove", id })}
      onAdd={(label) => dispatch({ type: "item_add", label })}
      onLease={(patch) => dispatch({ type: "lease_form", patch })}
      onAnswer={(key, value) => dispatch({ type: "eligibility", key, value })}
      onBack={() => dispatch({ type: "goto", step: 1 })}
      onPrice={onPrice}
    />
  );
}
