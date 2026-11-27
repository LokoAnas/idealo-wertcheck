import { useI18n } from "./i18n";
import { keyFigures } from "@/lib/report/summary";
import type { ReportView } from "./types";

// Print-only blocks. On screen they are hidden (.wc-print-only); on paper they turn the result
// into a dated record: what was found, where the prices come from, and how it is calculated.
// No names, no addresses.

export function PrintSnapshotHead({ view }: { view: ReportView }) {
  const { t, date, locale } = useI18n();
  return (
    <section className="wc-print-only wc-snap">
      <img className="wc-logo wc-logo--print" src="/idealo-logo.png" alt="idealo" width={98} height={30} />
      <h2 className="wc-h2 wc-display">{t("snap.title")}</h2>
      <p>{t("snap.sub")}</p>
      <p>
        <b suppressHydrationWarning>{t("snap.asOf", { date: date(view.snapshot.generatedAt) })}</b>{" "}
        {view.snapshot.live ? t("snap.live") : t("snap.saved")}
      </p>
      <ul>
        {keyFigures(view, locale).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </section>
  );
}

export function PrintSnapshotMethod({ view }: { view: ReportView }) {
  const { t } = useI18n();
  return (
    <section className="wc-print-only wc-snap wc-snap-method">
      <h2 className="wc-h3 wc-display">{t("snap.methodTitle")}</h2>
      <p>{t("snap.method1")}</p>
      <p>{t("snap.method2")}</p>
      <p>{t("snap.method3")}</p>
      <p>{t("snap.method4")}</p>
      {view.snapshot.answers.length > 0 && (
        <>
          <h2 className="wc-h3 wc-display">{t("snap.answersTitle")}</h2>
          <ul>
            {view.snapshot.answers.map((a) => (
              <li key={a.key}>
                {t(`elig.${a.key}`)} <b>{t(`elig.${a.answer}`)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function PrintSnapshotFoot() {
  const { t } = useI18n();
  return <p className="wc-print-only wc-snap-foot">{t("snap.footer")}</p>;
}
