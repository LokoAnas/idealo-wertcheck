import type { Locale } from "@/components/types";
import { de } from "./de";
import { en, type Key, type PluralBase } from "./en";

export type { Key, PluralBase };
export type Params = Record<string, string | number>;

const DICT: Record<Locale, Record<Key, string>> = { en, de };

export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

export function translate(locale: Locale, key: Key, params?: Params): string {
  return interpolate(DICT[locale][key] ?? en[key], params);
}

/** Plural by count: base.one for 1, base.other otherwise. {n} is filled in. */
export function translatePlural(locale: Locale, base: PluralBase, n: number, params?: Params): string {
  const key = `${base}.${n === 1 ? "one" : "other"}` as Key;
  return translate(locale, key, { n, ...params });
}

/** Split a template on {name} so parts can be React nodes: ["Look up the rent in ", <a/>, "."] */
export function splitTemplate<T>(template: string, parts: Record<string, T>): (string | T)[] {
  const out: (string | T)[] = [];
  let last = 0;
  for (const m of template.matchAll(/\{(\w+)\}/g)) {
    out.push(template.slice(last, m.index));
    out.push(m[1] in parts ? parts[m[1]] : m[0]);
    last = m.index! + m[0].length;
  }
  out.push(template.slice(last));
  return out.filter((p) => p !== "");
}

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "de";
}
export { DICT };
