import { describe, expect, it } from "vitest";
import { adaptSearchResponse, buildSearchArgs, parsePrice } from "./adapter";

// Trimmed from the real probe response (docs/idealo-schema-notes.md).
const realSample = {
  content: [{ type: "text", text: "ignored when structuredContent exists" }],
  structuredContent: {
    query: "Sofa 3-Sitzer",
    availableCategories: [{ categoryId: "30884", categoryName: "Sofas", amount: 0 }],
    results: [
      {
        productRef: "pr.v1.k1.PvmaECusAdW_HJZ5Ckxb7pBBq44FTPT8n1fZ5fBjLaEO11PBWg",
        itemType: "PRODUCT",
        siteId: 1,
        name: "MCW MCW-P20 Sofa-Garnitur 3-Sitzer (370g/m²) Liegefläche links",
        nameDelta: "hellgrau (100312)",
        price: "613,99 €",
        url: "https://www.idealo.de/preisvergleich/OffersOfProduct/214061922_-mcw.html",
        totalOfferCount: 5,
      },
      {
        productRef: "pr.v1.k1.hlvQ6nP_wWM41Boxi-6TV3831mQ5dJYLFOvC0Jo33iRQoPkJoA",
        itemType: "PRODUCT",
        name: "HomCom 3-Sitzer Boneless Sofa Chenille-Optik, grau, 248cm",
        price: "251,91 €",
        url: "https://www.idealo.de/preisvergleich/OffersOfProduct/213934130_-homcom.html",
        badges: { bargain: { discountRate: 13, tags: ["REGULAR"] } },
      },
      { productRef: "pr.x", itemType: "CLUSTER", name: "No price here" },
      { itemType: "PRODUCT", price: "10,00 €" }, // no name
    ],
  },
};

describe("adaptSearchResponse (real shape)", () => {
  const r = adaptSearchResponse(realSample);

  it("maps real hits and skips hits without name or price", () => {
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ price: 613.99, variant: "hellgrau (100312)" });
    expect(r[0].url).toContain("idealo.de");
    expect(r[1].price).toBe(251.91);
  });

  it("keeps productRef in memory only for the caller; the cache strips it", () => {
    expect(r[0].productRef).toBeDefined();
  });

  it("falls back to JSON in a text block when there is no structuredContent", () => {
    const viaText = adaptSearchResponse({
      content: [{ type: "text", text: JSON.stringify(realSample.structuredContent) }],
    });
    expect(viaText).toHaveLength(2);
  });

  it("throws on tool errors and unexpected shapes", () => {
    expect(() => adaptSearchResponse({ isError: true, content: [{ type: "text", text: "429 too many" }] })).toThrow(/429/);
    expect(() => adaptSearchResponse({ structuredContent: { nope: 1 } })).toThrow();
  });
});

describe("parsePrice (weird formats)", () => {
  it.each([
    ["613,99 €", 613.99],
    ["1.299,00 €", 1299],
    ["ab 89,90 €", 89.9],
    ["€ 1,299.00", 1299],
    ["1.299 €", 1299],
    ["12,5", 12.5],
    ["12.50", 12.5],
    ["1,299,000", 1299000],
    ["249", 249],
    [249.5, 249.5],
  ])("%s → %s", (input, expected) => expect(parsePrice(input)).toBeCloseTo(expected as number, 2));

  it.each([[""], ["n/a"], [0], [-5], [null], [undefined], [{}]])("%s → undefined", (v) =>
    expect(parsePrice(v)).toBeUndefined(),
  );

  it("nested and cents objects", () => {
    expect(parsePrice({ amount: "49,99 €" })).toBe(49.99);
    expect(parsePrice({ value: 19.9, currency: "EUR" })).toBe(19.9);
    expect(parsePrice({ cents: 6199 })).toBeCloseTo(61.99);
  });
});

describe("buildSearchArgs", () => {
  it("uses the real parameter names", () => {
    expect(buildSearchArgs("Sofa 3-Sitzer", "DE")).toEqual({
      query: "Sofa 3-Sitzer",
      country: "DE",
      filters: { availableOnly: true },
    });
  });
});
