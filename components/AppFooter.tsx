import { useI18n } from "./i18n";

export function AppFooter({ onDelete }: { onDelete?: () => void }) {
  const { t } = useI18n();
  return (
    <footer className="wc-footer">
      <span className="wc-footer-main">{t("footer.caveat")}</span>
      <span>{t("footer.prices")}</span>
      <span>{t("footer.concept")}</span>
      <a
        href="#delete"
        onClick={(e) => {
          e.preventDefault();
          onDelete?.();
        }}
      >
        {t("footer.delete")}
      </a>
    </footer>
  );
}
