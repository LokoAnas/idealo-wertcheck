import { useI18n } from "./i18n";
import type { Locale } from "./types";

export function LocaleToggle({
  value = "en",
  onChange,
  name = "wc-locale",
}: {
  value?: Locale;
  onChange?: (l: Locale) => void;
  name?: string;
}) {
  const { t } = useI18n();
  return (
    <div className="wc-seg" role="radiogroup" aria-label={t("lang.label")}>
      {(["en", "de"] as const).map((l) => (
        <label key={l}>
          <input
            type="radio"
            name={name}
            value={l}
            checked={value === l}
            onChange={() => onChange?.(l)}
            aria-label={l === "en" ? "English" : "Deutsch"}
          />
          <span>{l.toUpperCase()}</span>
        </label>
      ))}
    </div>
  );
}
