import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { en } from "@/lib/i18n/en";
import type { Locale } from "./types";
import { I18nProvider } from "./i18n";
import { AddDetailsScreen } from "./AddDetailsScreen";
import { LetterScreen } from "./LetterScreen";
import { PricingScreen } from "./PricingScreen";
import { ReportScreen } from "./ReportScreen";
import { ReviewScreen } from "./ReviewScreen";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { StepIndicator } from "./StepIndicator";
import { fixtureFiles, fixtureLetterFields, fixturePricingMid, fixtureReports, fixtureReview } from "./fixtures";
import { categoryOptions } from "@/lib/view/categories";

const render = (locale: Locale, node: React.ReactNode) => renderToStaticMarkup(<I18nProvider locale={locale}>{node}</I18nProvider>);
const decode = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");

function screens(locale: Locale) {
  const deOpts = categoryOptions((k) => (locale === "de" ? de[k] : en[k]));
  return {
    shell: render(locale, <><AppHeader locale={locale} /><StepIndicator current={2} /><AppFooter /></>),
    add: render(locale, <AddDetailsScreen files={fixtureFiles} text="" canSubmit={false} />),
    review: render(locale, <ReviewScreen {...fixtureReview} categoryOptions={deOpts} canPrice />),
    pricing: render(locale, <PricingScreen rows={fixturePricingMid} />),
    report: render(locale, <ReportScreen view={fixtureReports.far_above} scenario="new" onEditItem={() => {}} />),
    within: render(locale, <ReportScreen view={fixtureReports.within} scenario="new" />),
    cannot: render(locale, <ReportScreen view={fixtureReports.cannot_compare} scenario="new" />),
    letter: render(locale, <LetterScreen tab="de" fields={fixtureLetterFields} />),
  };
}

describe("screens in German", () => {
  const html = screens("de");
  const english = screens("en");

  it("show German chrome and numbers", () => {
    const report = decode(html.report);
    expect(report).toContain("Ihr Zuschlag liegt weit über dem Berliner Richtwert.");
    expect(report).toContain("10,6×");
    expect(report).toContain("36 €");
    expect(report).toContain("380 €");
    expect(report).toContain("Bis zu 344 € im Monat darüber, etwa 4.132 € im Jahr.");
    expect(decode(html.within)).toContain("Das wirkt angemessen");
    expect(decode(html.cannot)).toContain("Angemessener Möbelanteil für diese Wohnung: bis zu");
    expect(decode(html.letter)).toContain("Fragen Sie nach, wie der Zuschlag berechnet wurde.");
    expect(decode(html.review)).toContain("Mietbeginn");
    expect(decode(html.shell)).toContain("Meine Daten löschen");
  });

  it("report caveats and warnings arrive translated (engine strings)", () => {
    const report = decode(html.report);
    expect(report).toContain("nicht rechtsverbindlich");
    expect(report).not.toContain("not legally binding");
  });

  it("no UI string is left in English: every English UI value that has a German twin is absent", () => {
    // Skip short words and values that are the same in both languages.
    const pages = Object.values(html).map(decode).join(" ");
    const leftovers = (Object.keys(en) as (keyof typeof en)[])
      // item names ("Washing machine") are data from the lease or photos, not UI strings
      .filter((k) => !k.startsWith("letter.tab") && !k.startsWith("cat.") && en[k].length >= 14 && en[k] !== de[k] && !/\{\w+\}/.test(en[k]))
      .filter((k) => pages.includes(en[k].replace(/’/g, "'")) || pages.includes(en[k]))
      .map((k) => `${k}: ${en[k]}`);
    expect(leftovers).toEqual([]);
  });

  it("English rendering is unchanged by the language layer", () => {
    expect(decode(english.report)).toContain("Your surcharge is far above the Berlin guideline.");
    expect(decode(english.report)).toContain("10.6×");
    expect(decode(english.report)).toContain("Up to €344 a month above it, about €4,132 a year.");
    expect(decode(english.pricing)).toContain("Looking up prices on idealo…");
  });

  it("the letter sheet is German in the German tab regardless of UI language", () => {
    const sheetEn = decode(english.letter);
    const sheetDe = decode(html.letter);
    for (const s of [sheetEn, sheetDe]) expect(s).toContain("Auskunftsverlangen gemäß § 556g Abs. 3 BGB");
  });
});
