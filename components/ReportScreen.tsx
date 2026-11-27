import { CaveatsPanel } from "./CaveatsPanel";
import { ErrorBanner } from "./ErrorBanner";
import { Icon } from "./Icon";
import { ItemPriceTable, type ItemEdit } from "./ItemPriceTable";
import { NextStepsPanel } from "./NextStepsPanel";
import { PrintSnapshotFoot, PrintSnapshotHead, PrintSnapshotMethod } from "./PrintSnapshot";
import { RentBrakePanel } from "./RentBrakePanel";
import { ScenarioToggle } from "./ScenarioToggle";
import { SurchargeBar } from "./SurchargeBar";
import { VerdictHero } from "./VerdictHero";
import { useI18n } from "./i18n";
import type { IconName, LeaseFormHints, LeaseFormValues, ReportView, Scenario } from "./types";

export type ReportScreenProps = {
  view: ReportView;
  scenario: Scenario;
  /** change to replay the intro animation */
  replayKey?: string;
  /** messages already in the user's language */
  notices?: { tone: "info" | "error"; message: string }[];
  onScenario?: (s: Scenario) => void;
  onLetter?: () => void;
  onPrint?: () => void;
  onCopySummary?: () => void;
  /** message already in the user's language, e.g. "Summary copied" */
  toast?: string;
  onBack?: () => void;
  onEditItem?: (id: string, edit: ItemEdit) => void;
  onRentBrake?: (patch: { rentPerSqm?: string; size?: string }) => void;
  /** the surcharge field at the top of the report; omit to hide it */
  leaseBar?: { values: LeaseFormValues; hints?: LeaseFormHints; onChange: (patch: Partial<LeaseFormValues>) => void };
  /** the other of message/letter, offered as a small link */
  onOtherAction?: () => void;
};

export function ReportScreen({ view, scenario, replayKey, notices, onScenario, onLetter, onPrint, onCopySummary, toast, onBack, onEditItem, onRentBrake, leaseBar, onOtherAction }: ReportScreenProps) {
  const { t, eur } = useI18n();
  const fair = scenario === "best" ? view.fairBest : view.fairNew;
  const verdict = view.verdict;
  const tone = verdict === "within" ? "ok" : verdict === "cannot_compare" ? "none" : "over";
  const headline =
    verdict === "cannot_compare"
      ? t("headline.cannot", { fair: eur(fair) })
      : view.noSurchargeJustified
        ? t("headline.zero")
        : t(`headline.${verdict}`);
  const icon: IconName = verdict === "within" ? "okcircle" : verdict === "cannot_compare" ? "help" : "alert";

  return (
    <main className="wc-screen">
      <PrintSnapshotHead view={view} />
      <button type="button" className="wc-link-btn wc-back" onClick={onBack}>
        {t("report.back")}
      </button>
      {notices?.map((n) => (
        <div key={n.message} style={{ marginBottom: 16 }}>
          <ErrorBanner tone={n.tone} message={n.message} />
        </div>
      ))}
      <div className="wc-report-head">
        <span className="wc-verdict-icon" data-tone={tone}>
          <Icon name={icon} size={32} />
        </span>
        <h1 className="wc-h1 wc-display">{headline}</h1>
      </div>
      {leaseBar && <SurchargeBar amount={view.charged} values={leaseBar.values} hints={leaseBar.hints} onChange={leaseBar.onChange} />}
      <VerdictHero
        key={verdict + (replayKey ?? "")}
        verdict={verdict}
        charged={view.charged}
        fair={fair}
        scenario={scenario}
        overNew={view.overNew}
        overBest={view.overBest}
        noSurchargeJustified={view.noSurchargeJustified}
        fairBest={view.fairBest}
        action={view.primaryAction}
        onLetter={onLetter}
      />
      <ScenarioToggle value={scenario} bestValue={view.fairBest} onChange={onScenario} />
      <div className="wc-report-cols">
        <ItemPriceTable items={view.items} totals={view.totals} scenario={scenario} onEdit={onEditItem} />
        <NextStepsPanel action={view.primaryAction} onLetter={onLetter} onOtherAction={onOtherAction} onPrint={onPrint} onCopySummary={onCopySummary} toast={toast} />
      </div>
      <PrintSnapshotMethod view={view} />
      <CaveatsPanel warnings={view.warnings} caveats={view.caveats} />
      <PrintSnapshotFoot />
      <RentBrakePanel view={view.rentBrake} onChange={onRentBrake} />
    </main>
  );
}
