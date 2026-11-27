"use client";
import { useState, type ReactNode } from "react";
import { AddDetailsScreen } from "@/components/AddDetailsScreen";
import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { I18nProvider } from "@/components/i18n";
import { LetterScreen } from "@/components/LetterScreen";
import { PricingScreen } from "@/components/PricingScreen";
import { ReportScreen } from "@/components/ReportScreen";
import { ReviewScreen } from "@/components/ReviewScreen";
import { StepIndicator } from "@/components/StepIndicator";
import { Toast } from "@/components/Toast";
import {
  EXAMPLE_TEXT,
  fixtureFiles,
  fixtureLetterFields,
  fixturePricingDone,
  fixturePricingMid,
  fixtureReports,
  fixtureReview,
} from "@/components/fixtures";
import type { Locale, Scenario } from "@/components/types";
import type { Lang } from "@/lib/letter/template";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="wc-gallery-section">
      <h2 className="wc-display">{title}</h2>
      {children}
    </section>
  );
}

export function Gallery() {
  const [scenario, setScenario] = useState<Scenario>("new");
  const [tab, setTab] = useState<Lang>("de");
  const [locale, setLocale] = useState<Locale>("en");
  const noop = () => {};
  return (
    <I18nProvider locale={locale}>
    <div className="wc-page">
      <AppHeader status="live" locale={locale} onLocale={setLocale} />
      <StepIndicator current={4} />
      <main className="wc-screen">
        <h1 className="wc-h1 wc-display">Component gallery</h1>
        <p className="wc-lede-p">Presentational components with sample data from SPEC §13. No fetching, no state beyond the UI.</p>
        <div style={{ display: "grid", gap: 12, marginTop: 24 }}>
          <AppHeader status="warn" locale={locale} />
          <AppHeader status="replay" locale={locale} />
          <AppHeader status="offline" locale={locale} />
          <AppHeader status="noai" locale={locale} />
          <ErrorBanner tone="info" message="idealo didn’t respond. We switched to saved prices so you can continue." />
          <ErrorBanner tone="error" title="This PDF is password-protected" message="Upload an unlocked copy or type the surcharge." actionLabel="Try again" />
          <Toast message="Letter copied" />
        </div>
      </main>

      <Section title="1 · AddDetailsScreen">
        <AddDetailsScreen files={fixtureFiles} text={EXAMPLE_TEXT} canSubmit onText={noop} />
        <AddDetailsScreen files={[]} text="" canSubmit={false} />
        <AddDetailsScreen files={[]} text="" canSubmit loading stage="Reading 6 photos…" />
        <AddDetailsScreen files={[]} text="flat" canSubmit error={{ title: "The AI key is missing", message: "Add GEMINI_API_KEY to .env.local and restart.", actionLabel: "Try again" }} />
      </Section>

      <Section title="2 · ReviewScreen">
        <ReviewScreen {...fixtureReview} canPrice notices={["Possible duplicates — check the list."]} />
      </Section>

      <Section title="3 · PricingScreen (midway, then finished)">
        <PricingScreen rows={fixturePricingMid} />
        <PricingScreen rows={fixturePricingDone} />
        <PricingScreen
          rows={fixturePricingDone.map((r, i) => (i === 1 ? { ...r, status: "estimate" as const, matches: 0 } : r))}
          banner={{ tone: "info", message: "idealo didn’t respond. We switched to saved prices so you can continue." }}
          onContinue={noop}
        />
      </Section>

      <Section title="4 · ReportScreen variants">
        {(["far_above", "slightly_above", "within", "cannot_compare", "zero_fair", "estimates"] as const).map((k) => (
          <div key={k} style={{ borderTop: "1px solid var(--line)", marginTop: 32 }}>
            <p className="wc-hint" style={{ padding: "16px 24px 0" }}>variant: {k}</p>
            <ReportScreen view={fixtureReports[k]} scenario={scenario} onScenario={setScenario} replayKey={k} onEditItem={noop} />
          </div>
        ))}
      </Section>

      <Section title="5 · LetterScreen">
        <LetterScreen tab={tab} fields={fixtureLetterFields} toast="Letter copied" onTab={setTab} />
      </Section>
      <AppFooter />
    </div>
    </I18nProvider>
  );
}
