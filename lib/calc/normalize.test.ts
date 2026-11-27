import { describe, expect, it } from "vitest";
import { normalizeSurcharge } from "./normalize";
import { pickBestAge, resolveAge } from "./age";

describe("normalizeSurcharge", () => {
  it("month is unchanged", () => expect(normalizeSurcharge({ amount: 380, period: "month" }).monthly).toBe(380));
  it("week × 52 / 12", () => expect(normalizeSurcharge({ amount: 90, period: "week" }).monthly).toBeCloseTo(390));
  it("day × 365 / 12", () => expect(normalizeSurcharge({ amount: 10, period: "day" }).monthly).toBeCloseTo(304.1667, 3));
  it("percent × base rent", () =>
    expect(normalizeSurcharge({ amount: 15, period: "percent", baseRent: 1000 }).monthly).toBe(150));
  it("percent without base rent asks the user", () => {
    const r = normalizeSurcharge({ amount: 15, period: "percent" });
    expect(r.monthly).toBeUndefined();
    expect(r.needs).toBe("base_rent");
  });
});

describe("age resolution", () => {
  it("source priority", () => {
    expect(
      pickBestAge([
        { ageYears: 5, source: "condition_estimate" },
        { ageYears: 2, source: "label_date" },
        { ageYears: 4, source: "user_entered" },
      ])?.source,
    ).toBe("user_entered");
  });
  it("condition mapping", () => {
    expect(resolveAge({ condition: "new", ageSource: "default" }).ageYears).toBe(0);
    expect(resolveAge({ condition: "good", ageSource: "default" }).ageYears).toBe(3);
    expect(resolveAge({ condition: "worn", ageSource: "default" }).ageYears).toBe(6);
    expect(resolveAge({ condition: "damaged", ageSource: "default" }).ageYears).toBe(8);
  });
  it("unknown condition → default 3, labelled default", () => {
    expect(resolveAge({ condition: "unknown", ageSource: "default" })).toEqual({ ageYears: 3, ageSource: "default" });
  });
  it("real age source wins over condition", () => {
    expect(resolveAge({ condition: "worn", ageYears: 1, ageSource: "label_date" })).toEqual({ ageYears: 1, ageSource: "label_date" });
  });
});
