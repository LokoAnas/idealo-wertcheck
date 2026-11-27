import { useI18n } from "./i18n";
import type { LeaseFormHints, LeaseFormValues, SurchargePeriod } from "./types";

export function LeaseFactsForm({
  values,
  hints,
  onChange,
}: {
  values: LeaseFormValues;
  hints?: LeaseFormHints;
  onChange?: (patch: Partial<LeaseFormValues>) => void;
}) {
  const { t } = useI18n();
  const set = (patch: Partial<LeaseFormValues>) => onChange?.(patch);
  return (
    <div className="wc-facts">
      <div className="wc-field">
        <label className="wc-label" htmlFor="wc-f-sur">
          {t("lease.surcharge")}
        </label>
        <div className="wc-inline">
          <input
            id="wc-f-sur"
            className="wc-input wc-input--num"
            value={values.surcharge}
            inputMode="decimal"
            onChange={(e) => set({ surcharge: e.target.value })}
            placeholder={t("lease.optional")}
          />
          <span>{values.period === "percent" ? t("lease.pctOf") : t("lease.eurPer")}</span>
          <select
            className="wc-select"
            style={{ maxWidth: 150 }}
            value={values.period}
            aria-label={t("lease.period")}
            onChange={(e) => set({ period: e.target.value as SurchargePeriod })}
          >
            {(["month", "week", "day", "percent"] as const).map((p) => (
              <option key={p} value={p}>
                {t(`period.${p}`)}
              </option>
            ))}
          </select>
        </div>
        {hints?.surcharge && <span className="wc-form-hint">{t(hints.surcharge)}</span>}
      </div>
      <div className="wc-field">
        <label className="wc-label" htmlFor="wc-f-rent">
          {t("lease.rent")}
        </label>
        <div className="wc-inline">
          <input
            id="wc-f-rent"
            className="wc-input wc-input--num"
            value={values.totalRent}
            inputMode="decimal"
            onChange={(e) => set({ totalRent: e.target.value })}
          />
          <span>€</span>
          <div className="wc-radios" role="radiogroup" aria-label={t("lease.coldWarm")}>
            {(["cold", "warm"] as const).map((k) => (
              <label key={k}>
                <input type="radio" name="wc-kind" checked={values.rentKind === k} onChange={() => set({ rentKind: k })} />
                {t(`lease.${k}`)}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="wc-field">
        <label className="wc-label" htmlFor="wc-f-size">
          {t("lease.size")}
        </label>
        <div className="wc-inline">
          <input
            id="wc-f-size"
            className="wc-input wc-input--num"
            value={values.size}
            inputMode="decimal"
            onChange={(e) => set({ size: e.target.value })}
          />
          <span>m²</span>
        </div>
      </div>
      <div className="wc-field">
        <label className="wc-label" htmlFor="wc-f-start">
          {t("lease.start")}
        </label>
        <input
          id="wc-f-start"
          className="wc-input"
          style={{ maxWidth: 180 }}
          value={values.start}
          placeholder={t("lease.startPlaceholder")}
          onChange={(e) => set({ start: e.target.value })}
        />
        {hints?.start && <span className="wc-form-hint">{t(hints.start)}</span>}
      </div>
      <div className="wc-field" role="group" aria-labelledby="wc-f-signed">
        <span className="wc-label" id="wc-f-signed">
          {t("lease.signed")}
        </span>
        <div className="wc-radios">
          {(["yes", "no"] as const).map((v) => (
            <label key={v}>
              <input type="radio" name="wc-signed" checked={values.signed === v} onChange={() => set({ signed: v })} />
              {v === "yes" ? t("lease.signedYes") : t("lease.signedNo")}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
