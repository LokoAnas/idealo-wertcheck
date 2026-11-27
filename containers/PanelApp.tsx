"use client";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { EligibilityQuestions } from "@/components/EligibilityQuestions";
import { ErrorBanner } from "@/components/ErrorBanner";
import { FileChip } from "@/components/FileChip";
import { I18nProvider, useI18n } from "@/components/i18n";
import { ItemReviewList } from "@/components/ItemReviewList";
import { LeaseFactsForm } from "@/components/LeaseFactsForm";
import { NotCountedGroup } from "@/components/NotCountedGroup";
import { CompactReview, PanelIntro, PanelLoading } from "@/components/PanelParts";
import type { Locale } from "@/components/types";
import type { HealthResponse } from "@/app/api/health/route";
import { ApiError, deleteSession, extract, fetchHealth } from "@/lib/client/api";
import { usePricing } from "@/lib/client/usePricing";
import { useSessionSync } from "@/lib/client/useSessionSync";
import { initialState, reducer } from "@/lib/flow/state";
import { translate } from "@/lib/i18n";
import { categoryOptions } from "@/lib/view/categories";
import { ELIGIBILITY_QUESTIONS, applyLeaseForm, notCountedItems, reviewItems } from "@/lib/view/review";
import { statusFromHealth } from "@/lib/view/status";
import { translateDynamic } from "@/lib/i18n/dynamic";
import { LetterContainer } from "./LetterContainer";
import { PricingContainer } from "./PricingContainer";
import { ReportContainer } from "./ReportContainer";

// The extension's panel (EXTENSION_SPEC §5.3): the website's own flow in a narrow column. It loads
// the session the extension created, reads the listing automatically, prices the items and shows the
// result, all with the website's components, server routes and saved session state.

const LOCALE_KEY = "wertcheck.locale";

export function PanelApp({ sessionId, defaultLocale }: { sessionId?: string; defaultLocale: Locale }) {
  const [locale, setLocale] = useState<Locale>(defaultLocale);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCALE_KEY);
      if (saved === "en" || saved === "de") setLocale(saved);
      else if (navigator.language?.toLowerCase().startsWith("de")) setLocale("de");
    } catch {
      // storage blocked inside the iframe: keep the default
    }
  }, []);
  const choose = (l: Locale) => {
    setLocale(l);
    try {
      localStorage.setItem(LOCALE_KEY, l);
    } catch {
      // fine
    }
  };
  return (
    <I18nProvider locale={locale}>
      <PanelBody sessionId={sessionId} locale={locale} onLocale={choose} />
    </I18nProvider>
  );
}

function PanelBody({ sessionId, locale, onLocale }: { sessionId?: string; locale: Locale; onLocale: (l: Locale) => void }) {
  const { t, dyn } = useI18n();
  const [state, dispatch] = useReducer(reducer, locale, (l) => initialState(l));
  const [editing, setEditing] = useState(false);
  const [health, setHealth] = useState<HealthResponse | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [berlinAnswered, setBerlinAnswered] = useState(false);
  const [deleted, setDeleted] = useState(false);

  const sync = useSessionSync({ sessionId, state, dispatch });
  const { startPricing } = usePricing(state, dispatch);
  const startedFor = useRef(-1);
  const autoPriced = useRef(false);

  // keep the flow's language in step with the header toggle
  useEffect(() => dispatch({ type: "locale", locale }), [locale]);
  useEffect(() => {
    void fetchHealth().then(setHealth, () => undefined);
  }, []);

  // 1. Extraction starts by itself, once, when there is nothing saved yet.
  const extractionError = useRef<{ title?: string; message: string } | undefined>(undefined);
  useEffect(() => {
    if (!sessionId || sync.status !== "ready" || state.baseLease || startedFor.current === attempt) return;
    startedFor.current = attempt;
    extractionError.current = undefined;
    const photos = sync.meta?.files.filter((f) => f.kind === "image").length ?? 0;
    dispatch({ type: "extract_start", stage: photos > 0 ? { kind: "photos", n: photos } : { kind: "text" } });
    const merging = setTimeout(() => dispatch({ type: "extract_stage", stage: { kind: "merging" } }), 6000);
    extract({ sessionId })
      .then((res) =>
        dispatch({ type: "extract_ok", sessionId: res.sessionId, lease: res.lease, items: res.items, warnings: res.warnings, context: res.context, fileNotes: res.fileNotes, skipped: res.skipped }),
      )
      .catch((err) =>
        dispatch({
          type: "extract_failed",
          error: {
            titleKey: err instanceof ApiError ? (err.code === "missing_api_key" ? "err.aiKey" : err.code === "model_not_configured" ? "err.aiSetup" : err.code === "rate_limited" ? "err.busy" : "err.read") : "err.read",
            message: err instanceof ApiError ? err.message : "Something went wrong. Try again.",
          },
        }),
      )
      .finally(() => clearTimeout(merging));
    return () => clearTimeout(merging);
  }, [sessionId, sync.status, sync.meta, state.baseLease, attempt]);

  // 2. Pricing starts by itself after extraction, unless the user opened Edit (or a question is open).
  const asksBerlin = state.eligibility.inBerlin === "unknown" && state.listingContext?.inBerlin === "unknown" && !berlinAnswered;
  useEffect(() => {
    if (autoPriced.current || state.step !== 2 || editing || asksBerlin) return;
    if (!state.baseLease || state.result || state.skipped || !state.items.some((i) => i.included)) return;
    autoPriced.current = true;
    void startPricing();
  }, [state.step, state.baseLease, state.result, state.skipped, state.items, editing, asksBerlin, startPricing]);

  const options = useMemo(() => categoryOptions(t), [t]);
  const rows = useMemo(() => reviewItems(state.items), [state.items]);
  const hints = useMemo(() => (state.baseLease ? applyLeaseForm(state.leaseForm, state.baseLease).hints : {}), [state.leaseForm, state.baseLease]);

  const status = statusFromHealth(health);
  const deleteMyData = async () => {
    if (sessionId) await deleteSession(sessionId).catch(() => undefined);
    setDeleted(true);
  };

  // ── what to show ───────────────────────────────────────────────────────────
  let body: React.ReactNode;
  const title = sync.meta?.listing?.title;
  const itemCount = state.items.filter((i) => i.included).length;

  if (!sessionId) body = <Block><ErrorBanner tone="info" message={t("panel.noSession")} /></Block>;
  else if (deleted) body = <Block><ErrorBanner tone="info" message={t("toast.deleted")} /></Block>;
  else if (sync.status === "missing") body = <Block><ErrorBanner tone="error" title={t("panel.expiredTitle")} message={dyn("This session has expired. Check the listing again.")} /></Block>;
  else if (sync.status === "loading") body = <PanelLoading stage={t("add.reading")} />;
  else if (state.extracting)
    body = <PanelLoading stage={state.stage ? (state.stage.kind === "photos" ? t(state.stage.n === 1 ? "stage.photos.one" : "stage.photos.other", { n: state.stage.n }) : t(`stage.${state.stage.kind}`)) : t("add.reading")} />;
  else if (state.extractError)
    body = (
      <Block>
        <ErrorBanner tone="error" title={state.extractError.titleKey ? t(state.extractError.titleKey) : undefined} message={dyn(state.extractError.message)} actionLabel={t("err.retry")} onAction={() => setAttempt((a) => a + 1)} />
      </Block>
    );
  else if (!state.baseLease) body = <PanelLoading stage={t("add.reading")} />;
  else {
    const compact = (
      <CompactReview itemCount={itemCount} sizeSqm={state.baseLease.sizeSqm} editing={editing} onToggle={() => setEditing((e) => !e)}>
        <ItemReviewList
          items={rows}
          categoryOptions={options}
          onToggle={(id, included) => dispatch({ type: "item_toggle", id, included })}
          onQty={(id, qty) => dispatch({ type: "item_qty", id, qty })}
          onCategory={(id, category) => dispatch({ type: "item_category", id, category })}
          onAge={(id, years) => dispatch({ type: "item_age", id, years })}
          onRemove={(id) => dispatch({ type: "item_remove", id })}
          onAdd={(label) => dispatch({ type: "item_add", label })}
        />
        <NotCountedGroup items={notCountedItems(state.items)} open />
        <div>
          <h2 className="wc-aside-title wc-display">{t("review.leaseTitle")}</h2>
          <LeaseFactsForm values={state.leaseForm} hints={hints} onChange={(patch) => dispatch({ type: "lease_form", patch })} />
        </div>
        <div>
          <h2 className="wc-aside-title wc-display">{t("review.questionsTitle")}</h2>
          <EligibilityQuestions questions={ELIGIBILITY_QUESTIONS} values={state.eligibility} onChange={(key, value) => dispatch({ type: "eligibility", key, value })} />
        </div>
        <div>
          <h2 className="wc-aside-title wc-display">{t("panel.files")}</h2>
          <div className="wc-chips">
            {(sync.meta?.files ?? []).map((f) => {
              const note = state.fileNotes[f.id];
              return <FileChip key={f.id} name={f.originalName} status={note ? "error" : "ok"} message={note === "staged" ? t("file.staged") : note === "irrelevant" ? t("file.irrelevant") : undefined} />;
            })}
          </div>
        </div>
      </CompactReview>
    );
    const notices = state.notices.length > 0 && (
      <div className="wc-panel-block" style={{ display: "grid", gap: 8, paddingBottom: 0 }}>
        {state.notices.map((n) => (
          <ErrorBanner key={n} tone="info" message={dyn(n)} />
        ))}
      </div>
    );

    if (state.skipped) {
      body = (
        <>
          {notices}
          <div className="wc-panel-actions">
            <button type="button" className="wc-btn wc-btn--primary" onClick={() => { dispatch({ type: "manual_items" }); setEditing(true); }}>
              {t("panel.checkAnyway")}
            </button>
          </div>
        </>
      );
    } else if (state.step === 2) {
      body = (
        <>
          {notices}
          {asksBerlin && (
            <div className="wc-panel-block" style={{ paddingBottom: 0 }}>
              <p>{t("panel.berlinAsk")}</p>
              <EligibilityQuestions
                questions={["inBerlin"]}
                values={state.eligibility}
                onChange={(key, value) => {
                  dispatch({ type: "eligibility", key, value });
                  setBerlinAnswered(true);
                }}
              />
            </div>
          )}
          {compact}
          <div className="wc-panel-actions">
            <button type="button" className="wc-btn wc-btn--primary" disabled={itemCount === 0} onClick={() => { setEditing(false); void startPricing(); }}>
              {t("review.price")}
            </button>
          </div>
        </>
      );
    } else if (state.step === 3) {
      body = (
        <>
          {compact}
          <PricingContainer state={state} dispatch={dispatch} onRetry={() => void startPricing()} />
        </>
      );
    } else if (state.step === 4) {
      body = <ReportContainer state={state} dispatch={dispatch} />;
    } else {
      body = <LetterContainer state={state} dispatch={dispatch} />;
    }
  }

  return (
    <div className="wc-page wc-panel">
      <AppHeader status={status.state} statusLabel={status.labelKey ? translate(locale, status.labelKey) : undefined} locale={locale} onLocale={onLocale} />
      <PanelIntro title={title} />
      {body}
      {sessionId && state.baseLease && !deleted && (
        <div className="wc-panel-actions">
          <a href={`/?session=${encodeURIComponent(sessionId)}`} target="_blank" rel="noopener noreferrer">
            {t("panel.openFull")}
          </a>
        </div>
      )}
      <AppFooter onDelete={() => void deleteMyData()} />
    </div>
  );
}

const Block = ({ children }: { children: React.ReactNode }) => <div className="wc-panel-block">{children}</div>;
void translateDynamic;
