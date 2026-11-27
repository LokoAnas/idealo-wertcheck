import { useI18n } from "./i18n";

/** Where the website offers the browser extension: one clear download button and the install steps. */
export function ExtensionCard() {
  const { t } = useI18n();
  return (
    <section className="wc-ext" aria-labelledby="wc-ext-h">
      <div className="wc-ext-head">
        <div>
          <h2 id="wc-ext-h" className="wc-h3 wc-display">
            {t("ext.title")}
          </h2>
          <p className="wc-ext-lede">{t("ext.lede")}</p>
        </div>
        <a className="wc-btn wc-btn--primary wc-ext-btn" href="/wertcheck-extension.zip" download>
          {t("ext.download")}
        </a>
      </div>
      <ol className="wc-ext-steps">
        {(["ext.s1", "ext.s2", "ext.s3", "ext.s4", "ext.s5"] as const).map((k) => (
          <li key={k}>{t(k)}</li>
        ))}
      </ol>
    </section>
  );
}
