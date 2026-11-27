// Display formatting shared by view-model mappers and the letter. Pure, tested.

export type FormatLocale = "en" | "de";

/** English "€1,250" (matches the design export) or German "1.250 €". Whole euros unless decimals given. */
export function eur(n: number, decimals = 0, locale: FormatLocale = "en"): string {
  const opts = { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
  if (locale === "de") return Number(n).toLocaleString("de-DE", opts) + "\u00a0€";
  return "€" + Number(n).toLocaleString("en-US", opts);
}

/** Multiple shown with one decimal, rounded down so it never overstates: 10.65 → "10.6×" / "10,6×". */
export function ratioText(ratio: number, locale: FormatLocale = "en"): string {
  const t = (Math.floor(ratio * 10) / 10).toFixed(1);
  return (locale === "de" ? t.replace(".", ",") : t) + "×";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-01" → "01.12.2026". Anything else is returned unchanged. */
export function isoToDe(iso: string | undefined): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

/** "01.12.2026" → "2026-12-01"; undefined if not a valid calendar date. */
export function deToIso(de: string): string | undefined {
  const m = de.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return undefined;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return undefined;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** DD.MM.YYYY for today + days (local calendar date). */
export function deDatePlusDays(days: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Parse "380", "380,50", "1.250,00", "1,250.00" typed by a person. NaN-safe: returns undefined. */
export function parseNumberInput(raw: string): number | undefined {
  const s = raw.trim().replace(/[€\s]/g, "");
  if (!s || !/\d/.test(s)) return undefined;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let n: string;
  if (lastComma >= 0 && lastDot >= 0) n = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (lastComma >= 0) n = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (lastDot >= 0) n = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s;
  else n = s;
  const v = Number(n);
  return Number.isFinite(v) && v >= 0 ? v : undefined;
}
