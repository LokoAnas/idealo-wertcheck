import type { EligibilityAnswer, EligibilityKey } from "@/lib/types";
import { useI18n } from "./i18n";
import type { EligibilityValues } from "./types";

const OPTIONS: EligibilityAnswer[] = ["yes", "no", "unknown"];

export function EligibilityQuestions({
  questions,
  values,
  onChange,
}: {
  questions: EligibilityKey[];
  values: EligibilityValues;
  onChange?: (key: EligibilityKey, value: EligibilityAnswer) => void;
}) {
  const { t } = useI18n();
  return (
    <div>
      {questions.map((key) => (
        <div className="wc-q" key={key} role="group" aria-labelledby={`wc-q-${key}`}>
          <span id={`wc-q-${key}`}>{t(`elig.${key}`)}</span>
          <div className="wc-seg" role="radiogroup" aria-label={t(`elig.${key}`)} style={{ alignSelf: "flex-start" }}>
            {OPTIONS.map((v) => (
              <label key={v}>
                <input type="radio" name={`wc-elig-${key}`} checked={values[key] === v} onChange={() => onChange?.(key, v)} />
                <span>{t(`elig.${v}`)}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
