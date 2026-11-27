import { Icon } from "./Icon";
import { Toast } from "./Toast";
import { useI18n } from "./i18n";
import type { PrimaryAction } from "./types";

export function NextStepsPanel({
  action = "letter",
  onLetter,
  onOtherAction,
  onPrint,
  onCopySummary,
  toast,
}: {
  /** what the first step offers: ask before signing, or the formal letter after signing */
  action?: PrimaryAction;
  onLetter?: () => void;
  /** the other one of the two, as a small link */
  onOtherAction?: () => void;
  onPrint?: () => void;
  onCopySummary?: () => void;
  /** message already in the user's language */
  toast?: string;
}) {
  const { t } = useI18n();
  return (
    <aside className="wc-next" aria-label={t("next.aria")}>
      <h2 className="wc-h3 wc-display">{t("next.title")}</h2>
      <ol>
        <li>
          <div>
            <b>{action === "message" ? t("next.askBefore") : t("next.ask")}</b>
            <button type="button" className="wc-btn wc-btn--primary" onClick={onLetter}>
              {action === "message" ? t("hero.writeMessage") : t("hero.writeLetter")}
            </button>
            {onOtherAction && (
              <button type="button" className="wc-link-btn wc-small" onClick={onOtherAction}>
                {action === "message" ? t("next.alreadySigned") : t("next.notSigned")}
              </button>
            )}
          </div>
        </li>
        <li>
          <div>
            <b>{t("next.advice")}</b>
            <span className="wc-muted wc-small">{t("next.adviceSub")}</span>
          </div>
        </li>
        <li>
          <div>
            <b>{t("next.keep")}</b>
            <button type="button" className="wc-btn wc-btn--secondary" onClick={onPrint}>
              <Icon name="print" size={18} />
              {t("next.print")}
            </button>
            <button type="button" className="wc-btn wc-btn--secondary" onClick={onCopySummary}>
              <Icon name="copy" size={18} />
              {t("summary.copy")}
            </button>
            {toast && <Toast message={toast} />}
          </div>
        </li>
      </ol>
    </aside>
  );
}
