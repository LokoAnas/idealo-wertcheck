"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "./cx";
import { useI18n } from "./i18n";
import type { PrimaryAction, Scenario } from "./types";
import type { Verdict } from "@/lib/types";

// The measuring tape: the one place the design spends its boldness.

function niceMax(v: number): number {
  const x = Math.max(v, 1);
  const pow = Math.pow(10, Math.floor(Math.log10(x)));
  for (const c of [1, 2, 4, 5, 10]) if (c * pow >= x) return c * pow;
  return 10 * pow;
}
function majorStep(max: number): number {
  for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]) if (max / s <= 8) return s;
  return 1000;
}
// Hug the mark: left-aligned from it, or right-aligned to it when it sits in the right half.
function anchorStyle(pct: number): CSSProperties {
  return pct > 55
    ? { right: 100 - pct + "%", maxWidth: pct + "%" }
    : { left: pct + "%", maxWidth: `calc(100% - ${pct}%)` };
}

export type VerdictHeroProps = {
  verdict: Verdict;
  charged: number | null;
  /** guideline maximum for the active scenario, €/month */
  fair: number;
  scenario: Scenario;
  overNew: number | null;
  overBest: number | null;
  /** fair maximum is €0 while a surcharge is charged */
  noSurchargeJustified?: boolean;
  /** best-estimate guideline maximum, shown under the ruler when no surcharge is known */
  fairBest?: number;
  /** what the main button does when no surcharge is known */
  action?: PrimaryAction;
  onLetter?: () => void;
};

export function VerdictHero({ verdict, charged: chargedIn, fair, scenario, overNew, overBest, noSurchargeJustified, fairBest, action = "letter", onLetter }: VerdictHeroProps) {
  const { t, rich, eur, ratio: ratioFmt } = useI18n();
  const cannot = verdict === "cannot_compare" || chargedIn == null;
  const charged = cannot ? null : chargedIn;
  const tone = verdict === "within" ? "ok" : "over";
  const max = niceMax(Math.max(charged ?? 0, fair) * 1.05);
  const step = majorStep(max);
  const minor = step / 5;
  const pctOf = (v: number) => Math.min(100, (v / max) * 100);

  // Intro animation: the bar grows from €0, then the multiple fades in. SSR-safe.
  const [on, setOn] = useState(false);
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setOn(true);
      setIntro(false);
      return;
    }
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    const t = setTimeout(() => setIntro(false), 1100);
    return () => {
      cancelAnimationFrame(a);
      clearTimeout(t);
    };
  }, []);

  const ticks: ReactNode[] = [];
  for (let v = 0, i = 0; v <= max + 1e-9; v += minor, i++) {
    const isMajor = Math.abs(v / step - Math.round(v / step)) < 1e-9;
    ticks.push(<span key={"t" + i} className={cx("wc-tick", isMajor && "wc-tick--major")} style={{ left: pctOf(v) + "%" }} aria-hidden="true" />);
  }
  const labels: ReactNode[] = [];
  for (let m = 0, mi = 0; m <= max + 1e-9; m += step, mi++) {
    labels.push(
      <span
        key={"l" + mi}
        className={cx("wc-tick-label", mi % 2 === 1 && "wc-alt")}
        data-first={m === 0}
        data-last={Math.abs(m - max) < 1e-9}
        style={{ left: pctOf(m) + "%" }}
        aria-hidden="true"
      >
        {m === 0 ? eur(0) : String(m)}
      </span>,
    );
  }

  const fairPct = pctOf(fair);
  const chPct = charged == null ? 0 : pctOf(charged);
  const over = scenario === "best" ? overBest : overNew;
  const under = charged != null && charged <= fair;

  const tape = (
    <div
      className="wc-tape"
      role="img"
      aria-label={
        cannot
          ? t("hero.ruler.cannot", { fair: eur(fair) })
          : t("hero.ruler", { fair: eur(fair), charged: eur(charged!) })
      }
    >
      <div className="wc-scale">
        {ticks}
        {labels}
      </div>
      <div className="wc-lane">
        {!cannot && <div className="wc-bar" data-tone={tone} data-intro={intro} style={{ width: on ? chPct + "%" : "0%", ["--bar-final" as string]: chPct + "%" }} />}
      </div>
      <div className="wc-marker" style={{ left: fairPct + "%" }} />
    </div>
  );

  const fairLabel = (
    <div className="wc-anchor wc-anchor--top wc-hero-fig-wrap" data-align={fairPct > 55 ? "right" : "left"} style={anchorStyle(fairPct)}>
      <span className="wc-hero-fig wc-hero-fig--fair wc-display">{eur(fair)}</span>
      <span className="wc-anchor-cap">
        <b style={{ fontWeight: 500 }}>{t("hero.guideline")}</b>
        {scenario === "new" ? t("hero.evenNew") : t("hero.best")}
      </span>
    </div>
  );
  const chargedLabel = !cannot && (
    <div className="wc-anchor wc-anchor--bottom wc-hero-fig-wrap" data-align={chPct > 55 ? "right" : "left"} style={anchorStyle(chPct)}>
      <span className={cx("wc-hero-fig wc-display", "wc-hero-fig--" + tone)}>{eur(charged!)}</span>
      <span className="wc-anchor-cap">
        <b style={{ fontWeight: 500 }}>{t("hero.youPay")}</b> {t("hero.eachMonth")}
      </span>
    </div>
  );

  let below: ReactNode;
  if (cannot) {
    below = (
      <div className="wc-hero-cc">
        {fairBest != null && <p>{t("hero.cannotBest", { best: eur(fairBest) })}</p>}
        <p className="wc-muted">{t("hero.cannotText")}</p>
        <button type="button" className="wc-btn wc-btn--primary" onClick={onLetter}>
          {action === "message" ? t("hero.writeMessage") : t("hero.writeLetter")}
        </button>
      </div>
    );
  } else if (noSurchargeJustified || fair <= 0) {
    below = (
      <div className="wc-ratio" data-on={on} data-tone={tone}>
        <p className="wc-ratio-sub" style={{ marginTop: 0 }}>
          {rich("hero.zero", { over: <b>{eur(over ?? charged!)}</b>, year: <b>{eur((over ?? charged!) * 12)}</b> })}
        </p>
      </div>
    );
  } else {
    below = (
      <div className="wc-ratio" data-on={on} data-tone={tone}>
        <div className="wc-ratio-line">
          <span className="wc-ratio-fig wc-display">{ratioFmt(charged! / fair)}</span>
          <span className="wc-ratio-cap wc-display">{t("hero.ratioCap")}</span>
        </div>
        {under ? (
          <p className="wc-ratio-sub">{rich("hero.below", { diff: <b>{eur(fair - charged!)}</b> })}</p>
        ) : (
          <p className="wc-ratio-sub">{rich("hero.above", { over: <b>{eur(over ?? 0)}</b>, year: <b>{eur((over ?? 0) * 12)}</b> })}</p>
        )}
      </div>
    );
  }

  return (
    <section className="wc-hero" aria-label={t("hero.section")}>
      <div className="wc-tape-fig">{fairLabel}</div>
      {tape}
      {!cannot && (
        <div className="wc-tape-fig" style={{ height: "auto", minHeight: "calc(64px + 36px)" }}>
          {chargedLabel}
        </div>
      )}
      {below}
    </section>
  );
}
