import { useI18n } from "./i18n";
import type { Scenario } from "./types";

export function ScenarioToggle({
  value = "new",
  bestValue,
  onChange,
}: {
  value?: Scenario;
  /** guideline maximum under "best estimate", €/month */
  bestValue: number;
  onChange?: (s: Scenario) => void;
}) {
  const { t, eur } = useI18n();
  return (
    <div className="wc-scenario">
      <div className="wc-seg wc-seg--lg" role="radiogroup" aria-label={t("scenario.label")}>
        <label>
          <input type="radio" name="wc-scen" checked={value === "new"} onChange={() => onChange?.("new")} />
          <span>{t("scenario.new")}</span>
        </label>
        <label>
          <input type="radio" name="wc-scen" checked={value === "best"} onChange={() => onChange?.("best")} />
          <span>{t("scenario.best", { fair: eur(bestValue) })}</span>
        </label>
      </div>
      <span className="wc-hint">{value === "new" ? t("scenario.hintNew") : t("scenario.hintBest")}</span>
    </div>
  );
}
