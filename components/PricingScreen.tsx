import { ErrorBanner } from "./ErrorBanner";
import { PricingProgress } from "./PricingProgress";
import { useI18n } from "./i18n";
import type { BannerView, PricingRowView } from "./types";

export function PricingScreen({
  rows,
  banner,
  onRetry,
  onContinue,
}: {
  rows: PricingRowView[];
  /** message and labels already in the user's language */
  banner?: BannerView;
  onRetry?: () => void;
  /** shown once pricing finished with estimates or failures, so the user decides */
  onContinue?: () => void;
}) {
  const { t, eur } = useI18n();
  const settled = rows.filter((r) => r.status === "done" || r.status === "estimate");
  const total = settled.reduce((a, r) => a + (r.price ?? 0), 0);
  const allDone = rows.length > 0 && rows.every((r) => r.status !== "queued" && r.status !== "searching");
  return (
    <main className="wc-screen">
      <h1 className="wc-h1 wc-display">{allDone ? t("pricing.done") : t("pricing.busy")}</h1>
      {banner && (
        <div style={{ marginTop: 24 }}>
          <ErrorBanner {...banner} onAction={onRetry} />
        </div>
      )}
      <div className="wc-two wc-two--pricing">
        <div>
          <PricingProgress rows={rows} onRetry={onRetry} />
          <p className="wc-tfoot">{t("pricing.via")}</p>
          {allDone && onContinue && (
            <div className="wc-continue">
              <button type="button" className="wc-btn wc-btn--primary" onClick={onContinue}>
                {t("pricing.continue")}
              </button>
            </div>
          )}
        </div>
        <aside className="wc-total" aria-label={t("pricing.total")}>
          <div>{t("pricing.total")}</div>
          <div className="wc-total-fig wc-display">{eur(total)}</div>
          <div className="wc-total-sub">{t("pricing.totalSub", { done: settled.length, all: rows.length })}</div>
        </aside>
      </div>
    </main>
  );
}
