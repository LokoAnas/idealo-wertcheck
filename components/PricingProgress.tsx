import { Icon } from "./Icon";
import { useI18n } from "./i18n";
import type { PricingRowView } from "./types";

export function PricingProgress({ rows, onRetry }: { rows: PricingRowView[]; onRetry?: () => void }) {
  const { t, tp, eur } = useI18n();
  return (
    <ul className="wc-rows" style={{ borderTop: 0 }} aria-live="polite">
      {rows.map((r) => {
        const st = r.status;
        const lead =
          st === "done" ? (
            <Icon name="check" size={20} className="wc-ico-done" />
          ) : st === "estimate" ? (
            <Icon name="alert" size={20} className="wc-ico-est" />
          ) : st === "failed" ? (
            <Icon name="alert" size={20} className="wc-ico-fail" />
          ) : st === "searching" ? (
            <span className="wc-pulse" aria-hidden="true" />
          ) : (
            <span style={{ width: 20 }} />
          );
        const note =
          st === "done"
            ? tp("pricing.row.comparable", r.matches ?? 0)
            : st === "estimate"
              ? t("pricing.row.estimate")
              : st === "failed"
                ? t("pricing.row.failed")
                : st === "searching"
                  ? t("pricing.row.searching")
                  : "";
        const hasPrice = (st === "done" || st === "estimate") && r.price !== undefined;
        return (
          <li className="wc-prow" key={r.id} data-status={st}>
            {lead}
            <div className="wc-prow-name">{r.label}</div>
            {st === "estimate" || st === "failed" ? (
              <button type="button" className="wc-link-btn wc-small" onClick={onRetry}>
                {t("pricing.row.retry")}
              </button>
            ) : (
              <span className="wc-prow-note">{note}</span>
            )}
            {hasPrice ? (
              <span className="wc-prow-price">{eur(r.price!)}</span>
            ) : st === "searching" ? (
              <span className="wc-skel" style={{ width: 64, height: 22 }} aria-hidden="true" />
            ) : (
              <span className="wc-prow-price" />
            )}
          </li>
        );
      })}
    </ul>
  );
}
