"use client";
import { createContext, Fragment, useContext, useMemo, type ReactNode } from "react";
import { eur, ratioText } from "@/lib/format";
import { translateDynamic } from "@/lib/i18n/dynamic";
import { formatDate } from "@/lib/report/summary";
import { splitTemplate, translate, translatePlural, DICT, type Key, type Params, type PluralBase } from "@/lib/i18n";
import type { Locale } from "./types";

// Strings for presentational components. This is a lookup, not logic: components still only
// receive props. Without a provider the language is English, so components render standalone.

export type I18n = {
  locale: Locale;
  t: (key: Key, params?: Params) => string;
  /** plural by count: key base without .one/.other */
  tp: (base: PluralBase, n: number, params?: Params) => string;
  /** a template with React nodes in the {placeholders} */
  rich: (key: Key, parts: Record<string, ReactNode>) => ReactNode;
  /** engine and API messages that arrive in English */
  dyn: (text: string) => string;
  eur: (n: number, decimals?: number) => string;
  /** long date and time in the UI language */
  date: (iso: string) => string;
  ratio: (r: number) => string;
};

function make(locale: Locale): I18n {
  return {
    locale,
    t: (key, params) => translate(locale, key, params),
    tp: (base, n, params) => translatePlural(locale, base, n, params),
    rich: (key, parts) => (
      <>
        {splitTemplate<ReactNode>(DICT[locale][key], parts).map((p, i) => (
          <Fragment key={i}>{p}</Fragment>
        ))}
      </>
    ),
    dyn: (text) => translateDynamic(locale, text),
    eur: (n, d = 0) => eur(n, d, locale),
    date: (iso) => formatDate(iso, locale),
    ratio: (r) => ratioText(r, locale),
  };
}

const Ctx = createContext<I18n>(make("en"));

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo(() => make(locale), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = (): I18n => useContext(Ctx);
