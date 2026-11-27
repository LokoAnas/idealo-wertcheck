import type { ReactNode } from "react";
import { useI18n } from "./i18n";

// Small presentational parts of the extension panel (EXTENSION_SPEC §5.3). The rest of the panel is
// the website's own components.

/** The listing's title on one line (truncated) and the transparency note. */
export function PanelIntro({ title }: { title?: string }) {
  const { t } = useI18n();
  return (
    <div className="wc-panel-intro">
      {title && (
        <p className="wc-panel-title" title={title}>
          {title}
        </p>
      )}
      <p className="wc-panel-note wc-muted wc-small">{t("panel.note")}</p>
    </div>
  );
}

/** Extraction in progress: staged text and skeleton rows, never a bare spinner. */
export function PanelLoading({ stage }: { stage: string }) {
  return (
    <div className="wc-panel-block">
      <div className="wc-stage" role="status">
        <span className="wc-pulse" aria-hidden="true" />
        {stage}
      </div>
      <div className="wc-skel-rows" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div className="wc-skel-row" key={i}>
            <span className="wc-skel wc-skel-thumb" />
            <div style={{ display: "grid", gap: 8 }}>
              <span className="wc-skel" style={{ width: 62 - i * 9 + "%" }} />
              <span className="wc-skel" style={{ width: "34%", height: 12 }} />
            </div>
            <span className="wc-skel" style={{ height: 36 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Compact review: "Found 6 items · 40 m²" with an Edit link that expands the full review inline
 * (EXTENSION_SPEC §5.3 point 3). The expanded content is the website's own ItemReviewList and forms.
 */
export function CompactReview({
  itemCount,
  sizeSqm,
  editing,
  onToggle,
  children,
}: {
  itemCount: number;
  sizeSqm?: number;
  editing: boolean;
  onToggle?: () => void;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const size = sizeSqm ? `${sizeSqm} m²` : "";
  const line =
    itemCount === 1
      ? size ? t("panel.foundOne", { size }) : t("panel.foundOneNoSize")
      : size ? t("panel.found", { n: itemCount, size }) : t("panel.foundNoSize", { n: itemCount });
  return (
    <section className="wc-compact-review" aria-label={t("review.leaseTitle")}>
      <div className="wc-compact-line">
        <span className="wc-compact-summary">{itemCount === 0 ? t("panel.noItems") : line}</span>
        <button type="button" className="wc-link-btn" aria-expanded={editing} onClick={onToggle}>
          {editing ? t("panel.done") : t("panel.edit")}
        </button>
      </div>
      {editing && <div className="wc-compact-body">{children}</div>}
    </section>
  );
}
