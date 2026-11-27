"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { I18nProvider } from "@/components/i18n";
import { StepIndicator } from "@/components/StepIndicator";
import { Toast } from "@/components/Toast";
import type { Locale } from "@/components/types";
import type { HealthResponse } from "@/app/api/health/route";
import { deleteSession, fetchHealth } from "@/lib/client/api";
import { usePricing } from "@/lib/client/usePricing";
import { useSessionSync } from "@/lib/client/useSessionSync";
import { clearFlow, loadFlow, saveFlow } from "@/lib/client/storage";
import { initialState, reducer, restorable, toSnapshot, type Snapshot } from "@/lib/flow/state";
import { translate, isLocale, type Key } from "@/lib/i18n";
import { translateDynamic } from "@/lib/i18n/dynamic";
import { statusFromHealth } from "@/lib/view/status";
import { AddDetailsContainer } from "./AddDetailsContainer";
import { LetterContainer } from "./LetterContainer";
import { PricingContainer } from "./PricingContainer";
import { ReportContainer } from "./ReportContainer";
import { ReviewContainer } from "./ReviewContainer";

const LOCALE_KEY = "wertcheck.locale";
const HEALTH_MS = 60_000;

/** Owns the flow state and the side effects (health, pricing stream, storage). Screens get containers. */
export function FlowApp({ defaultLocale = "en" }: { defaultLocale?: Locale }) {
  const [state, dispatch] = useReducer(reducer, defaultLocale, (l) => initialState(l));
  const [health, setHealth] = useState<HealthResponse | "error" | undefined>();
  const [toast, setToast] = useState<Key | undefined>();
  const [hydrated, setHydrated] = useState(false);
  // "Open full report" from the extension panel: ?session=<id> loads that session's saved flow
  const [syncId, setSyncId] = useState<string | undefined>();

  const stateRef = useRef(state);
  stateRef.current = state;

  // restore after a refresh (non-sensitive fields only), and the saved language
  useEffect(() => {
    try {
      const l = localStorage.getItem(LOCALE_KEY);
      if (isLocale(l)) dispatch({ type: "locale", locale: l });
    } catch {
      // storage blocked
    }
    const query = new URLSearchParams(window.location.search);
    const lang = query.get("lang");
    if (isLocale(lang)) dispatch({ type: "locale", locale: lang }); // the panel passes its language to the print tab
    const fromUrl = query.get("session") ?? undefined;
    if (fromUrl) {
      setSyncId(fromUrl);
    } else {
      const snap = loadFlow<Partial<Snapshot>>();
      if (restorable(snap)) dispatch({ type: "hydrate", state: snap });
    }
    setHydrated(true);
  }, []);

  // ?print=report (opened by the extension panel's Print button): print once the saved report is on screen
  const printed = useRef(false);
  useEffect(() => {
    if (printed.current || state.step !== 4 || !state.result) return;
    const query = new URLSearchParams(window.location.search);
    if (query.get("print") !== "report") return;
    printed.current = true;
    query.delete("print");
    window.history.replaceState(null, "", `${window.location.pathname}?${query.toString()}`);
    void document.fonts.ready.then(() => setTimeout(() => window.print(), 600));
  }, [state.step, state.result]);

  useEffect(() => {
    if (!hydrated) return;
    if (state.step >= 2) saveFlow(toSnapshot(state));
  }, [hydrated, state]);

  useEffect(() => {
    document.documentElement.lang = state.locale;
    try {
      localStorage.setItem(LOCALE_KEY, state.locale);
    } catch {
      // storage blocked
    }
  }, [state.locale]);

  // idealo status for the header badge
  useEffect(() => {
    let alive = true;
    const tick = () =>
      fetchHealth().then(
        (h) => alive && setHealth(h),
        () => alive && setHealth("error"),
      );
    void tick();
    const id = setInterval(tick, HEALTH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Dev only: /?demo=review, report or letter seeds the flow so screens can be checked quickly.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const demo = new URLSearchParams(window.location.search).get("demo");
    if (demo !== "review" && demo !== "report" && demo !== "letter") return;
    void import("@/components/fixtures").then(({ fixtureItems, fixtureResult }) => {
      void import("@/lib/example").then(({ EXAMPLE_LEASE }) => {
        dispatch({ type: "extract_ok", sessionId: "demo", lease: EXAMPLE_LEASE, items: fixtureItems, warnings: [] });
        if (demo === "report") dispatch({ type: "hydrate", state: { result: fixtureResult, step: 4 } });
        if (demo === "letter") dispatch({ type: "hydrate", state: { result: fixtureResult, step: 5 } });
      });
    });
  }, []);

  const { startPricing, abortPricing } = usePricing(state, dispatch);
  const sync = useSessionSync({ sessionId: syncId, state, dispatch });

  const deleteMyData = useCallback(async () => {
    abortPricing();
    const id = stateRef.current.sessionId;
    if (id) await deleteSession(id).catch(() => {});
    clearFlow();
    dispatch({ type: "reset", locale: stateRef.current.locale });
    setToast("toast.deleted");
    setTimeout(() => setToast(undefined), 2500);
  }, []);

  const loc = state.locale;
  const sessionNotice = sync.status === "missing" ? translateDynamic(loc, "This session has expired. Check the listing again.") : undefined;
  const status = statusFromHealth(health === "error" ? undefined : health);
  const statusLabel = health === "error" ? translate(loc, "status.appOffline") : status.labelKey ? translate(loc, status.labelKey) : undefined;
  const statusTitle =
    health === "error"
      ? undefined
      : status.titleKey
        ? translate(loc, status.titleKey, status.titleParams)
        : status.titleText
          ? translateDynamic(loc, status.titleText)
          : undefined;

  return (
    <I18nProvider locale={loc}>
    <div className="wc-page">
      <AppHeader
        status={health === "error" ? "offline" : status.state}
        statusLabel={statusLabel}
        statusTitle={statusTitle}
        locale={state.locale}
        onLocale={(locale) => dispatch({ type: "locale", locale })}
      />
      <StepIndicator current={state.step} />
      {state.step === 1 && <AddDetailsContainer state={state} dispatch={dispatch} />}
      {state.step === 2 && <ReviewContainer state={state} dispatch={dispatch} onPrice={() => void startPricing()} />}
      {state.step === 3 && <PricingContainer state={state} dispatch={dispatch} onRetry={() => void startPricing()} />}
      {state.step === 4 && <ReportContainer state={state} dispatch={dispatch} />}
      {state.step === 5 && <LetterContainer state={state} dispatch={dispatch} />}
      <AppFooter onDelete={() => void deleteMyData()} />
      {sessionNotice && (
        <div style={{ position: "fixed", left: 24, bottom: 24 }}>
          <Toast message={sessionNotice} />
        </div>
      )}
      {toast && (
        <div style={{ position: "fixed", left: 24, bottom: 24 }}>
          <Toast message={translate(loc, toast)} />
        </div>
      )}
    </div>
    </I18nProvider>
  );
}
