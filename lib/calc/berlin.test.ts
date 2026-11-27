import { describe, expect, it } from "vitest";
import { computeScenario, currentValue, fewMovableItemsWarning, remainingFraction } from "./berlin";
import { assembleAnalysis } from "./analysis";
import { makeItem, makePrice } from "./testHelpers";
import type { LeaseFacts } from "../types";

describe("Berlin guideline formula", () => {
  it("€5,000 new → €100/month", () => {
    const items = [makeItem({ id: "a", category: "sofa" })];
    expect(computeScenario(items, [makePrice("a", 5000)], "allNew").fairMonthlyMax).toBeCloseTo(100);
  });

  it("€5,000 at 4 years old → €60/month", () => {
    const items = [makeItem({ id: "a", category: "sofa", ageYears: 4, ageSource: "landlord_stated" })];
    expect(computeScenario(items, [makePrice("a", 5000)], "bestEstimate").fairMonthlyMax).toBeCloseTo(60);
  });

  it("items older than 10 years contribute €0", () => {
    expect(remainingFraction(10)).toBe(0);
    expect(remainingFraction(14)).toBe(0);
    expect(currentValue(1000, 1, 12)).toBe(0);
    const items = [makeItem({ id: "a", category: "sofa", ageYears: 12, ageSource: "user_entered" })];
    expect(computeScenario(items, [makePrice("a", 1000)], "bestEstimate").fairMonthlyMax).toBe(0);
  });

  it("multiplies by quantity", () => {
    expect(currentValue(50, 4, 0)).toBe(200);
  });

  it("excluded items (fitted kitchen) never count", () => {
    const items = [
      makeItem({ id: "a", category: "sofa" }),
      makeItem({ id: "k", category: "fitted_kitchen", included: false, exclusionReason: "fitted_kitchen" }),
    ];
    const prices = [makePrice("a", 400), makePrice("k", 5000)];
    expect(computeScenario(items, prices, "allNew").itemsValue).toBe(400);
  });

  it("allNew ignores age; bestEstimate assumes 3 years when unknown", () => {
    const items = [makeItem({ id: "a", category: "sofa" })];
    const prices = [makePrice("a", 1000)];
    expect(computeScenario(items, prices, "allNew").itemsValue).toBe(1000);
    expect(computeScenario(items, prices, "bestEstimate").itemsValue).toBeCloseTo(700);
  });

  it("warns for fewer than 3 movable items or built-ins only", () => {
    const two = [makeItem({ id: "a", category: "sofa" }), makeItem({ id: "b", category: "desk" })];
    expect(fewMovableItemsWarning(two)).toBeDefined();
    const builtIn = [
      makeItem({ id: "a", category: "built_in_wardrobe", isBuiltIn: true }),
      makeItem({ id: "b", category: "bathroom_cabinet", isBuiltIn: true }),
      makeItem({ id: "c", category: "built_in_wardrobe", isBuiltIn: true }),
    ];
    expect(fewMovableItemsWarning(builtIn)).toBeDefined();
    const three = [...two, makeItem({ id: "c", category: "chair" })];
    expect(fewMovableItemsWarning(three)).toBeUndefined();
  });
});

describe("demo case (SPEC §13)", () => {
  const items = [
    makeItem({ id: "sofa", category: "sofa" }),
    makeItem({ id: "bed", category: "bed_frame" }),
    makeItem({ id: "ward", category: "wardrobe" }),
    makeItem({ id: "table", category: "dining_table" }),
    makeItem({ id: "fridge", category: "fridge", ageYears: 3, ageSource: "label_date" }),
    makeItem({ id: "wm", category: "washing_machine" }),
    makeItem({ id: "kit", category: "fitted_kitchen", included: false, exclusionReason: "fitted_kitchen" }),
  ];
  const prices = [
    makePrice("sofa", 399), makePrice("bed", 349), makePrice("ward", 179),
    makePrice("table", 149), makePrice("fridge", 329), makePrice("wm", 379),
  ];
  const lease: LeaseFacts = { surchargeMonthly: 380, surchargeSource: "stated_in_document", confidence: 1 };

  it("reproduces the expected numbers", () => {
    const r = assembleAnalysis({ sessionId: "s", lease, items, prices, eligibility: {}, idealoMode: "replay" });
    expect(r.scenarios.allNew.itemsValue).toBe(1784);
    expect(r.scenarios.allNew.fairMonthlyMax).toBeCloseTo(35.68, 2);
    expect(r.scenarios.bestEstimate.itemsValue).toBeCloseTo(1248.8, 1);
    expect(r.scenarios.bestEstimate.fairMonthlyMax).toBeCloseTo(24.98, 2);
    expect(r.ratioAllNew).toBeCloseTo(10.65, 1);
    expect(r.overpaymentMonthlyAllNew).toBeCloseTo(344.32, 2);
    expect(r.overpaymentYearlyAllNew).toBeCloseTo(4131.84, 1);
    expect(r.verdict).toBe("far_above");
  });

  it("cannot_compare when the surcharge is unknown", () => {
    const r = assembleAnalysis({
      sessionId: "s", lease: { surchargeSource: "not_stated", confidence: 1 },
      items, prices, eligibility: {}, idealoMode: "replay",
    });
    expect(r.verdict).toBe("cannot_compare");
    expect(r.overpaymentMonthlyAllNew).toBeUndefined();
  });

  it("flags unpriced included items and always includes the required caveats", () => {
    const r = assembleAnalysis({
      sessionId: "s", lease, items, prices: prices.slice(0, 5),
      eligibility: { inBerlin: "no", temporaryUse: "yes" }, idealoMode: "replay",
    });
    expect(r.warnings.some((w) => w.includes("could not be priced"))).toBe(true);
    expect(r.caveats.length).toBe(3 + 2);
  });
});
