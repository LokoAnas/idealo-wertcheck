"use client";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { I18nProvider, useI18n } from "@/components/i18n";
import { LetterView } from "@/components/LetterView";
import { LETTER_DATA, LETTER_READY, type LetterPrintData } from "@/lib/client/print";

function Sheet({ data }: { data: LetterPrintData }) {
  const { t } = useI18n();
  useEffect(() => {
    // wait for fonts (the signature face) and layout, then open the print dialog
    let cancelled = false;
    void document.fonts.ready.then(() => setTimeout(() => !cancelled && window.print(), 400));
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <div className="wc-page">
      <AppHeader locale={data.locale} />
      <main className="wc-screen wc-letter-screen">
        <div className="wc-letter-actions" style={{ marginBottom: 16 }}>
          <button type="button" className="wc-btn wc-btn--primary" onClick={() => window.print()}>
            {t("letter.print")}
          </button>
        </div>
        <LetterView lang={data.lang} kind={data.kind} fields={data.fields} />
      </main>
    </div>
  );
}

export function PrintLetter() {
  const [data, setData] = useState<LetterPrintData | undefined>();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== LETTER_DATA) return;
      setData(e.data.data as LetterPrintData);
    };
    window.addEventListener("message", onMessage);
    if (window.opener) window.opener.postMessage({ type: LETTER_READY }, window.location.origin);
    const t = setTimeout(() => setMissing(true), 4000);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(t);
    };
  }, []);

  if (data) {
    return (
      <I18nProvider locale={data.locale}>
        <Sheet data={data} />
      </I18nProvider>
    );
  }
  return <p style={{ padding: 24 }}>{missing ? "Open the letter from the Wertcheck panel again, then press Print." : ""}</p>;
}
