import type { ReportView } from "@/components/types";
import { eur, ratioText } from "../format";
import { translate, type Key } from "../i18n";
import { translateDynamic } from "../i18n/dynamic";
import type { Locale } from "@/components/types";

// Plain-text summary of the result for the clipboard: for the tenant's own records or to send to a
// tenants' association. It contains no names or addresses, and every figure is dated.

const AGE_ASSUMED = new Set(["default", "condition_estimate"]);

export function formatDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "long", timeStyle: "short" });
}

function ageText(locale: Locale, years: number, source: string): string {
  const y = Number.isInteger(years) ? String(years) : years.toFixed(1);
  const n = locale === "de" ? y.replace(".", ",") : y;
  const base = translate(locale, "age.years", { n });
  if (AGE_ASSUMED.has(source)) return `${base}*`;
  return `${base} (${translate(locale, `age.short.${source}` as Key)})`;
}

/** The headline figures as sentences. Used by the printed snapshot and the copied summary. */
export function keyFigures(view: ReportView, locale: Locale): string[] {
  const t = (key: Key, params?: Record<string, string | number>) => translate(locale, key, params);
  const money = (n: number) => eur(n, 0, locale);
  const out: string[] = [];
  if (view.charged != null) out.push(t("snap.youPay", { amount: money(view.charged) }));
  out.push(t("snap.fairNew", { amount: money(view.fairNew) }), t("snap.fairBest", { amount: money(view.fairBest) }));
  if (view.charged == null) out.push(t("snap.notStated"));
  else if (view.fairNew > 0 && view.charged <= view.fairNew) out.push(t("snap.within", { diff: money(view.fairNew - view.charged) }));
  else if (view.fairNew > 0) {
    out.push(t("snap.over", { ratio: ratioText(view.charged / view.fairNew, locale), over: money(view.overNew ?? 0), year: money((view.overNew ?? 0) * 12) }));
  } else out.push(t("headline.zero"));
  return out;
}

export function summaryText(view: ReportView, locale: Locale): string {
  const t = (key: Key, params?: Record<string, string | number>) => translate(locale, key, params);
  const money = (n: number, d = 0) => eur(n, d, locale);
  const dyn = (s: string) => translateDynamic(locale, s);
  const lines: string[] = [];

  lines.push(t("snap.title"), t("snap.sub"));
  lines.push(
    `${t("snap.asOf", { date: formatDate(view.snapshot.generatedAt, locale) })} ${view.snapshot.live ? t("snap.live") : t("snap.saved")}`,
    "",
  );

  lines.push(...keyFigures(view, locale));

  // items
  lines.push("", t("snap.itemsTitle"));
  const notCounted: string[] = [];
  for (const i of view.items) {
    if (!i.included) {
      notCounted.push(`${i.name} (${t(`notCounted.${i.notCountedReason ?? "user"}` as Key)})`);
      continue;
    }
    const kind = t(`snap.kind.${i.priceKind}` as Key);
    lines.push(
      "- " +
        t("snap.line", {
          qty: i.qty,
          name: i.name,
          price: i.newPrice == null ? "—" : money(i.newPrice),
          kind,
          age: ageText(locale, i.ageYears, i.ageSource),
          value: `${money(i.valueNew)} / ${money(i.valueBest)}`,
        }),
    );
    if (i.priceKind === "idealo" && i.productName) {
      lines.push("  " + (i.comparables === 1 ? t("snap.sourceOne", { name: i.productName }) : t("snap.source", { n: i.comparables, name: i.productName })));
      if (i.url) lines.push("  " + i.url);
    }
    if (i.note) lines.push("  " + dyn(i.note));
  }
  lines.push(`${t("table.total")}: ${money(view.totals.newPrice)} ${t("table.newMeta").toLowerCase()}, ${money(view.totals.valueNew)} / ${money(view.totals.valueBest)}`);
  if (notCounted.length) lines.push("", `${t("snap.notCountedTitle")}: ${notCounted.join("; ")}`);

  // method
  lines.push("", t("snap.methodTitle"), t("snap.method1"), t("snap.method2"), t("snap.method3"), t("snap.method4"));

  // eligibility answers
  if (view.snapshot.answers.length) {
    lines.push("", t("snap.answersTitle"));
    for (const a of view.snapshot.answers) lines.push(`- ${t(`elig.${a.key}` as Key)} ${t(`elig.${a.answer}` as Key)}`);
  }

  // warnings and caveats
  lines.push("", t("snap.notesTitle"));
  for (const n of [...view.warnings, ...view.caveats]) lines.push(`- ${dyn(n)}`);
  lines.push("", t("snap.footer"));
  return lines.join("\n");
}
