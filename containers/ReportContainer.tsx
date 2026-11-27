"use client";
import { printReport } from "@/lib/client/print";
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch } from "react";
import type { ItemEdit } from "@/components/ItemPriceTable";
import { useI18n } from "@/components/i18n";
import { ReportScreen } from "@/components/ReportScreen";
import { assembleAnalysis } from "@/lib/calc/analysis";
import { recalculate } from "@/lib/client/api";
import type { Action, FlowState } from "@/lib/flow/state";
import type { AnalysisResult, Eligibility } from "@/lib/types";
import { copyText } from "@/lib/client/clipboard";
import { summaryText } from "@/lib/report/summary";
import { applyItemEdit, reportView } from "@/lib/view/report";
import { applyLeaseForm } from "@/lib/view/review";

export function ReportContainer({ state, dispatch }: { state: FlowState; dispatch: Dispatch<Action> }) {
  const { t, locale } = useI18n();
  const result = state.result;
  const view = useMemo(() => (result ? reportView(result, state.rentBrake, { signed: state.leaseForm.signed }) : undefined), [result, state.rentBrake, state.leaseForm.signed]);
  const leaseCheck = useMemo(() => (state.baseLease ? applyLeaseForm(state.leaseForm, state.baseLease) : undefined), [state.leaseForm, state.baseLease]);

  // Edits update the page at once, then /api/recalculate settles the numbers (SPEC §11 #32).
  const latest = useRef<AnalysisResult | undefined>(result);
  latest.current = result;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const [toast, setToast] = useState<string | undefined>();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const copySummary = async () => {
    if (!view) return;
    setToast((await copyText(summaryText(view, locale))) ? t("toast.summaryCopied") : t("toast.copyFailed"));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(undefined), 2200);
  };

  const onEditItem = useCallback(
    (id: string, edit: ItemEdit) => {
      if (!latest.current) return;
      const edited = applyItemEdit(latest.current, id, edit);
      latest.current = edited;
      dispatch({ type: "result", result: edited });
      clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        const toSend = latest.current!;
        try {
          dispatch({ type: "result", result: await recalculate(toSend) });
        } catch {
          // route unreachable: the same pure function runs locally
          dispatch({
            type: "result",
            result: assembleAnalysis({
              sessionId: toSend.sessionId,
              lease: toSend.lease,
              items: toSend.items,
              prices: toSend.prices,
              eligibility: toSend.eligibility as Eligibility,
              idealoMode: toSend.idealoMode,
              warnings: toSend.warnings,
            }),
          });
        }
      }, 250);
    },
    [dispatch],
  );

  // Typing a surcharge recalculates (/api/recalculate) and the ruler animates the red bar in.
  const leaseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(leaseTimer.current), []);
  const onLeaseChange = useCallback(
    (patch: Partial<FlowState["leaseForm"]>) => {
      dispatch({ type: "lease_form", patch });
      if (!("signed" in patch) || Object.keys(patch).length > 1) {
        clearTimeout(leaseTimer.current);
        leaseTimer.current = setTimeout(async () => {
          const cur = latest.current;
          const base = baseLeaseRef.current;
          if (!cur || !base) return;
          const { lease } = applyLeaseForm({ ...formRef.current }, base);
          const next: AnalysisResult = { ...cur, lease };
          const prevCharged = cur.lease.surchargeMonthly;
          let out: AnalysisResult;
          try {
            out = await recalculate(next);
          } catch {
            out = assembleAnalysis({ sessionId: next.sessionId, lease, items: next.items, prices: next.prices, eligibility: next.eligibility as Eligibility, idealoMode: next.idealoMode, warnings: next.warnings });
          }
          dispatch({ type: "result", result: out });
          // a surcharge appearing or changing plays the ruler's red bar again
          if (prevCharged !== out.lease.surchargeMonthly) dispatch({ type: "goto", step: 4 });
        }, 450);
      }
    },
    [dispatch],
  );
  const formRef = useRef(state.leaseForm);
  formRef.current = state.leaseForm;
  const baseLeaseRef = useRef(state.baseLease);
  baseLeaseRef.current = state.baseLease;

  if (!result || !view) return null;

  return (
    <ReportScreen
      view={view}
      scenario={state.scenario}
      replayKey={String(state.reportRun)}
      notices={result.idealoMode === "replay" ? [{ tone: "info", message: t("report.saved") }] : undefined}
      onScenario={(scenario) => dispatch({ type: "scenario", scenario })}
      onLetter={() => dispatch({ type: "open_letter", kind: view.primaryAction })}
      onOtherAction={() => dispatch({ type: "open_letter", kind: view.primaryAction === "message" ? "letter" : "message" })}
      leaseBar={{ values: state.leaseForm, hints: leaseCheck?.hints, onChange: onLeaseChange }}
      onPrint={() => printReport(state.sessionId, locale)}
      onCopySummary={() => void copySummary()}
      toast={toast}
      onBack={() => dispatch({ type: "goto", step: 2 })}
      onEditItem={onEditItem}
      onRentBrake={(patch) => dispatch({ type: "rent_brake", patch })}
    />
  );
}
