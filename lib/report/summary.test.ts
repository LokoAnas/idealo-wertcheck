import { describe, expect, it } from "vitest";
import { keyFigures, summaryText, formatDate } from "./summary";
import { fixtureReports, fixtureResult } from "@/components/fixtures";
import { reportView } from "../view/report";

const far = fixtureReports.far_above;

describe("summaryText (English)", () => {
  const t = summaryText(far, "en");

  it("is dated and says where the prices come from", () => {
    expect(t).toContain("Möbliert-Check snapshot");
    expect(t).toMatch(/Prices as of \d{1,2} November 2026/);
    expect(t).toContain("Live idealo prices.");
    expect(summaryText(reportView({ ...fixtureResult, idealoMode: "replay" }, { rentPerSqm: "", size: "" }), "en")).toContain("Saved idealo prices, not a live lookup.");
  });

  it("has the headline figures, both scenarios and the multiple", () => {
    expect(t).toContain("You pay: €380 a month");
    expect(t).toContain("Guideline maximum, even if everything were new: €36 a month");
    expect(t).toContain("Guideline maximum, best estimate: €25 a month");
    expect(t).toContain("10.6× the guideline maximum. Up to €344 a month above it, about €4,132 a year.");
  });

  it("lists every counted item with price, source, age, values and the idealo link", () => {
    expect(t).toContain("- 1 × 3-seater fabric sofa, grey: €399 (idealo), 3 yrs*, value €399 / €279");
    expect(t).toContain("https://www.idealo.de/preisvergleich/example/item_01-1.html");
    expect(t).toContain("3 comparable idealo products, for example: Comparable 1");
    expect(t).toContain("1 × Fridge-freezer: €329 (idealo), 3 yrs (label)");
    expect(t).toContain("Total: €1,784");
    expect(t).toContain("Not counted: Fitted kitchen (already counted in the Berlin rent index)");
  });

  it("explains the method, the user's eligibility answers and the caveats", () => {
    expect(t).toContain("How this is calculated");
    expect(t).toContain("Current value = new price × quantity × (1 − age ÷ 10 years)");
    expect(t).toContain("Is the flat in Berlin? Yes");
    expect(t).toContain("The Berlin guideline is not legally binding");
    expect(t.trim().endsWith("Prices via idealo. A concept for idealo.")).toBe(true);
  });

  it("contains no personal data and no placeholder junk", () => {
    expect(t).not.toContain("Neukölln"); // the district stays out
    expect(t).not.toMatch(/undefined|NaN|\[object/);
  });

  it("marks estimates and manual prices, without a fake link", () => {
    const est = summaryText(fixtureReports.estimates, "en");
    expect(est).toContain("(estimate, no idealo match)");
    expect(est).toContain("Check this price.");
    const manual = summaryText(reportView({ ...fixtureResult, prices: fixtureResult.prices.map((p) => (p.itemId === "item_01" ? { ...p, status: "manual", matches: [] } : p)) }, { rentPerSqm: "", size: "" }), "en");
    expect(manual).toContain("(entered by you)");
  });

  it("covers the other verdicts: within, not stated, zero guideline maximum", () => {
    expect(summaryText(fixtureReports.within, "en")).toMatch(/a month below the guideline maximum/);
    expect(summaryText(fixtureReports.cannot_compare, "en")).toContain("The surcharge is not stated, so there is nothing to compare.");
    expect(summaryText(fixtureReports.cannot_compare, "en")).not.toContain("You pay:");
    expect(summaryText(fixtureReports.zero_fair, "en")).toContain("no longer justifies any surcharge");
  });
});

describe("summaryText (German)", () => {
  // German amounts use a non-breaking space before €; compare with a normal one
  const t = summaryText(far, "de").replace(/\u00a0/g, " ");
  it("is German, with German number formats and translated engine messages", () => {
    expect(t).toContain("Möbliert-Check: Übersicht");
    expect(t).toMatch(/Preise vom \d{1,2}\. November 2026/);
    expect(t).toContain("Sie zahlen: 380 € im Monat");
    expect(t).toContain("10,6× der Richtwert-Obergrenze");
    expect(t).toContain("So wird gerechnet");
    expect(t).toContain("Der Berliner Richtwert ist nicht rechtsverbindlich");
    expect(t).toContain("Liegt die Wohnung in Berlin? Ja");
    expect(t).toContain("3 J.*");
  });
  it("keeps the product names as idealo wrote them", () => expect(t).toContain("Comparable 1"));
});

describe("helpers", () => {
  it("keyFigures is what both the printout and the copy use", () => {
    expect(keyFigures(far, "en")).toHaveLength(4);
    expect(keyFigures(fixtureReports.cannot_compare, "en")).toHaveLength(3);
  });
  it("formatDate falls back to the raw text for a bad date", () => expect(formatDate("not a date", "en")).toBe("not a date"));
});
