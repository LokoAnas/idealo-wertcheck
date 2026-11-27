"use client";
import type { Lang, LetterFields, LetterKind } from "@/lib/letter/template";
import type { Locale } from "@/components/types";

// Printing. In a normal tab window.print() just works. Inside the extension (side panel or drawer) the page is
// framed and the browser doesn't print from there, so the report or letter opens in its own tab and prints from
// that tab (a user click opens it, so the popup is allowed).

export const isEmbedded = (): boolean => {
  try {
    return window.parent !== window;
  } catch {
    return true;
  }
};

/** The report: the new tab loads the saved session and prints it. */
export function printReport(sessionId: string | undefined, locale: Locale): void {
  if (!isEmbedded() || !sessionId) return window.print();
  const url = `/?session=${encodeURIComponent(sessionId)}&print=report&lang=${locale}`;
  if (!window.open(url, "_blank")) window.print(); // popup blocked: best effort
}

export type LetterPrintData = { locale: Locale; lang: Lang; kind: LetterKind; fields: LetterFields };
export const LETTER_READY = "wertcheck-letter-ready";
export const LETTER_DATA = "wertcheck-letter-data";

/**
 * The letter: its fields (names, address, signature) are never saved on the server, so they go straight to the
 * new tab, same origin, through postMessage. Nothing travels in a URL.
 */
export function printLetter(data: LetterPrintData): void {
  if (!isEmbedded()) return window.print();
  const w = window.open("/print/letter", "_blank");
  if (!w) return window.print();
  const onMessage = (e: MessageEvent) => {
    if (e.source !== w || e.origin !== window.location.origin || e.data?.type !== LETTER_READY) return;
    w.postMessage({ type: LETTER_DATA, data }, window.location.origin);
    window.removeEventListener("message", onMessage);
  };
  window.addEventListener("message", onMessage);
  setTimeout(() => window.removeEventListener("message", onMessage), 30_000);
}
