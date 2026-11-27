import { useI18n } from "./i18n";

export function LoadExampleButton({ onClick }: { onClick?: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" className="wc-link-btn" onClick={onClick}>
      {t("add.example")}
    </button>
  );
}
