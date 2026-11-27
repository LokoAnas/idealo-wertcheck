import { Icon } from "./Icon";
import { useI18n } from "./i18n";
import type { RentBrakeView } from "./types";

export function RentBrakePanel({
  view,
  open,
  onChange,
}: {
  view: RentBrakeView;
  open?: boolean;
  onChange?: (patch: { rentPerSqm?: string; size?: string }) => void;
}) {
  const { t, rich, eur } = useI18n();
  return (
    <details className="wc-rb" open={open}>
      <summary>
        <Icon name="chev" size={16} />
        {t("rb.summary")}
      </summary>
      <div className="wc-rb-body">
        {!view.available ? (
          <p className="wc-muted wc-small" style={{ maxWidth: "60ch" }}>
            {t("rb.needCold")}
          </p>
        ) : (
          <>
            <p className="wc-muted wc-small" style={{ maxWidth: "60ch" }}>
              {rich("rb.intro", {
                link: (
                  <a href="https://www.stadtentwicklung.berlin.de/wohnen/mietspiegel/" target="_blank" rel="noreferrer">
                    {t("rb.link")}
                  </a>
                ),
              })}
            </p>
            <div className="wc-rb-grid">
              <div className="wc-field">
                <label className="wc-label" htmlFor="wc-rb-p">{t("rb.rentLabel")}</label>
                <input id="wc-rb-p" className="wc-input wc-input--num" inputMode="decimal" value={view.rentPerSqm} onChange={(e) => onChange?.({ rentPerSqm: e.target.value })} placeholder="11.50" />
              </div>
              <div className="wc-field">
                <label className="wc-label" htmlFor="wc-rb-s">{t("rb.sizeLabel")}</label>
                <input id="wc-rb-s" className="wc-input wc-input--num" inputMode="decimal" value={view.size} onChange={(e) => onChange?.({ size: e.target.value })} />
              </div>
            </div>
            {view.allowed != null && (
              <div className="wc-rb-out">
                <div>{t("rb.out")}</div>
                <b>{eur(view.allowed)}</b>
                <span>{t("rb.perMonth")}</span>
                <p className="wc-muted wc-small" style={{ marginTop: 8 }}>{t("rb.note")}</p>
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}
