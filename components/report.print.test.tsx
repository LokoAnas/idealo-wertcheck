import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "./i18n";
import { ReportScreen } from "./ReportScreen";
import { fixtureReports } from "./fixtures";
import type { Locale } from "./types";

const render = (variant: keyof typeof fixtureReports, locale: Locale = "en") =>
  renderToStaticMarkup(<I18nProvider locale={locale}><ReportScreen view={fixtureReports[variant]} scenario="new" onCopySummary={() => {}} onPrint={() => {}} toast={undefined} /></I18nProvider>);

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("print-only record", () => {
  const html = render("far_above");

  it("has the dated head, the method and the footer as print-only blocks", () => {
    const blocks = html.match(/class="wc-print-only[^"]*"/g) ?? [];
    expect(blocks.length).toBeGreaterThanOrEqual(8); // head, method, foot, 6 item sources
    const t = text(html);
    expect(t).toContain("Möbliert-Check snapshot");
    expect(t).toContain("How this is calculated");
    expect(t).toContain("Your answers to the eligibility questions");
    expect(t).toContain("Prices via idealo. A concept for idealo.");
  });

  it("each idealo-priced row prints its comparable count, product and link", () => {
    expect(html).toContain("wc-tsource");
    expect(html).toContain("https://www.idealo.de/preisvergleich/example/item_01-1.html");
    expect(text(html)).toContain("3 comparable idealo products, for example: Comparable 1");
  });

  it("the printed source is made of real anchors, so the PDF has clickable links", () => {
    const hrefs = [...html.matchAll(/<a class="(wc-turl|wc-turl-name)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    for (const n of ["01", "02", "03", "04", "05", "06"]) {
      const url = `https://www.idealo.de/preisvergleich/example/item_${n}-1.html`;
      expect(hrefs).toContainEqual(["wc-turl", url]); // the URL itself
      expect(hrefs).toContainEqual(["wc-turl-name", url]); // the product name
    }
    // plus the price link in the table: three clickable targets per product
    expect(html.match(/href="https:\/\/www\.idealo\.de\/preisvergleich\/example\/item_01-1\.html"/g)).toHaveLength(4); // price (cell + narrow meta) + name + url
  });

  it("estimates print no source link", () => {
    const est = render("estimates");
    expect(est).not.toContain("item_05-1.html"); // fallback row has no comparables
    expect(est).toContain("Estimate, no idealo match");
  });

  it("the ruler bar carries its final length for print", () => {
    expect(html).toMatch(/--bar-final:\s*\d+(\.\d+)?%/);
  });

  it("the screen has the Copy summary button next to Print report", () => {
    const t = text(html);
    expect(t).toContain("Print report");
    expect(t).toContain("Copy summary");
  });

  it("German print record and button", () => {
    const de = text(render("far_above", "de"));
    expect(de).toContain("Möbliert-Check: Übersicht");
    expect(de).toContain("So wird gerechnet");
    expect(de).toContain("Übersicht kopieren");
    expect(de).toContain("Bericht drucken");
    expect(de).toMatch(/Preise vom \d{1,2}\. November 2026/);
  });

  it("not-stated results explain there is nothing to compare", () => {
    expect(text(render("cannot_compare"))).toContain("The surcharge is not stated, so there is nothing to compare.");
  });
});

describe("idealo logo", () => {
  it("the printed record starts with the logo", () => {
    const html = render("far_above");
    expect(html).toMatch(/<img class="wc-logo wc-logo--print" src="\/idealo-logo\.png" alt="idealo"/);
    expect(html.indexOf("wc-logo--print")).toBeLessThan(html.indexOf("Möbliert-Check snapshot"));
  });
});
