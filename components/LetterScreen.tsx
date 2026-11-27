import { Icon } from "./Icon";
import { LetterView } from "./LetterView";
import { Toast } from "./Toast";
import { useI18n } from "./i18n";
import type { Lang, LetterFields, LetterKind } from "@/lib/letter/template";

const TABS: Lang[] = ["de", "en"];

export function LetterScreen({
  tab,
  kind = "letter",
  fields,
  toast,
  onKind,
  onTab,
  onField,
  onCopy,
  onPrint,
  onBack,
}: {
  tab: Lang;
  /** "message": ask before you sign (polite, no legal demand). "letter": the formal information request. */
  kind?: LetterKind;
  fields: LetterFields;
  /** message to show, already in the user's language */
  toast?: string;
  onKind?: (k: LetterKind) => void;
  onTab?: (t: Lang) => void;
  onField?: (key: keyof LetterFields, value: string) => void;
  onCopy?: () => void;
  onPrint?: () => void;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  return (
    <main className="wc-screen wc-letter-screen">
      <button type="button" className="wc-link-btn wc-back" onClick={onBack}>
        {t("letter.back")}
      </button>
      <h1 className="wc-h1 wc-display">{kind === "message" ? t("message.h1") : t("letter.h1")}</h1>
      <p className="wc-lede-p">{kind === "message" ? t("message.lede") : t("letter.lede")}</p>
      {onKind && (
        <div className="wc-seg wc-letter-kind" role="radiogroup" aria-label={t("letter.h1")} style={{ marginTop: 24 }}>
          {(["message", "letter"] as const).map((k) => (
            <label key={k}>
              <input type="radio" name="wc-letter-kind" checked={kind === k} onChange={() => onKind(k)} />
              <span>{k === "message" ? t("mode.before") : t("mode.after")}</span>
            </label>
          ))}
        </div>
      )}
      <div className="wc-letter-top">
        <div className="wc-tabs" role="tablist">
          {TABS.map((l) => (
            <button key={l} type="button" role="tab" className="wc-tab" aria-selected={tab === l} onClick={() => onTab?.(l)}>
              {t(`letter.tab.${l}`)}
            </button>
          ))}
        </div>
      </div>
      <LetterView lang={tab} kind={kind} fields={fields} onField={onField} />
      <p className="wc-form-hint wc-letter-use-name">
        {kind === "message" ? t("message.hint") : t("letter.signHint")}
        {kind === "letter" && tab === "de" && !fields.signature.trim() && fields.tenantName.trim() && (
          <>
            {" "}
            <button type="button" className="wc-link-btn wc-small" onClick={() => onField?.("signature", fields.tenantName.trim())}>
              {t("letter.useName")}
            </button>
          </>
        )}
      </p>
      <div className="wc-letter-actions">
        <button type="button" className="wc-btn wc-btn--primary" onClick={onCopy}>
          <Icon name="copy" size={18} />
          {kind === "message" ? t("message.copy") : t("letter.copy")}
        </button>
        <button type="button" className="wc-btn wc-btn--secondary" onClick={onPrint}>
          <Icon name="print" size={18} />
          {t("letter.print")}
        </button>
        {toast && <Toast message={toast} />}
      </div>
      {kind === "letter" && (
        <section className="wc-letter-next">
          <h2 className="wc-h3 wc-display">{t("letter.nextTitle")}</h2>
          <ul>
            <li>{t("letter.next1")}</li>
            <li>{t("letter.next2")}</li>
            <li>{t("letter.next3")}</li>
          </ul>
        </section>
      )}
    </main>
  );
}
