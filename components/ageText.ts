import type { AgeSource } from "@/lib/types";
import type { I18n } from "./i18n";
import type { Key } from "@/lib/i18n/en";

const ASSUMED = new Set<AgeSource>(["default", "condition_estimate"]);

export const isAssumed = (s: AgeSource) => ASSUMED.has(s);

function years(i18n: I18n, y: number): string {
  const text = Number.isInteger(y) ? String(y) : y.toFixed(1);
  return i18n.t("age.years", { n: i18n.locale === "de" ? text.replace(".", ",") : text });
}

/** Review list: "3 yrs (assumed)" / "3 J. (laut Typenschild)". */
export function ageLong(i18n: I18n, y: number, source: AgeSource): string {
  const suffix = ASSUMED.has(source) ? i18n.t("age.assumed") : i18n.t(`age.${source}` as Key);
  return `${years(i18n, y)} ${suffix}`;
}

/** Report table, narrow column: "3 yrs*" / "3 yrs (label)". */
export function ageShort(i18n: I18n, y: number, source: AgeSource): string {
  if (ASSUMED.has(source)) return `${years(i18n, y)}*`;
  return `${years(i18n, y)} (${i18n.t(`age.short.${source}` as Key)})`;
}
