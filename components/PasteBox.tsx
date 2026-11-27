import { useI18n } from "./i18n";

export function PasteBox({
  value,
  onChange,
  id = "wc-paste",
}: {
  value: string;
  onChange?: (v: string) => void;
  id?: string;
}) {
  const { t } = useI18n();
  return (
    <div className="wc-field">
      <label className="wc-label" htmlFor={id}>
        {t("add.pasteLabel")}
      </label>
      <textarea
        id={id}
        className="wc-textarea"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={t("add.pastePlaceholder")}
      />
    </div>
  );
}
