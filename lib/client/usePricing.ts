"use client";
import { useCallback, useRef, type Dispatch } from "react";
import type { Action, FlowState } from "../flow/state";
import { applyLeaseForm } from "../view/review";
import { ApiError } from "./api";
import { streamPrice } from "./sse";

/**
 * Streams /api/price and feeds the events into the flow. Started from a click, never from an effect,
 * so React strict mode can't double it. Shared by the website and the extension panel.
 */
export function usePricing(state: FlowState, dispatch: Dispatch<Action>) {
  const stateRef = useRef(state);
  stateRef.current = state;
  const abortRef = useRef<AbortController | undefined>(undefined);

  const startPricing = useCallback(async () => {
    const s = stateRef.current;
    if (!s.baseLease) return;
    const { lease } = applyLeaseForm(s.leaseForm, s.baseLease);
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;
    dispatch({ type: "pricing_start" });
    try {
      await streamPrice(
        { sessionId: s.sessionId ?? "local", items: s.items, lease, eligibility: s.eligibility },
        (event) => dispatch({ type: "price_event", event }),
        ctl.signal,
      );
    } catch (err) {
      dispatch({ type: "pricing_failed", message: err instanceof ApiError ? err.message : "Pricing stopped unexpectedly. Try again." });
    }
  }, [dispatch]);

  const abortPricing = useCallback(() => abortRef.current?.abort(), []);
  return { startPricing, abortPricing };
}
