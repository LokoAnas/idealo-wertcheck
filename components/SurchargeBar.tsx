import { LeaseFactsForm } from "./LeaseFactsForm";
import { useI18n } from "./i18n";
import type { LeaseFormHints, LeaseFormValues } from "./types";

/**
 * The surcharge stays visible at the top of the report (EXTENSION_SPEC §4.6): one line when it is
 * filled ("Surcharge: €380 a month · Edit"), open with a prompt when it isn't. The fields are the
 * website's LeaseFactsForm, not a copy, so behaviour and normalisation are identical.
 */
export function SurchargeBar({
  amount,
  values,
  hints,
  onChange,
}: {
  /** the normalized €/month in the current result, or null when no surcharge is known */
  amount: number | null;
  values: LeaseFormValues;
  hints?: LeaseFormHints;
  onChange?: (patch: Partial<LeaseFormValues>) => void;
}) {
  const { t, eur } = useI18n();
  const filled = amount != null;
  return (
    <details className="wc-surcharge-bar" open={!filled}>
      <summary>
        <span>{filled ? t("bar.surcharge", { amount: eur(amount) }) : t("bar.empty")}</span>
        <span className="wc-surcharge-bar-edit"> · {filled ? t("bar.edit") : t("bar.enter")}</span>
      </summary>
      <div className="wc-surcharge-bar-body">
        {!filled && <p className="wc-muted wc-small">{t("bar.prompt")}</p>}
        <LeaseFactsForm values={values} hints={hints} onChange={onChange} />
      </div>
    </details>
  );
}
