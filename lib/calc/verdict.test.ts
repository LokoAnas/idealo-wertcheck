import { describe, expect, it } from "vitest";
import { computeVerdict } from "./verdict";

describe("verdict thresholds", () => {
  const fair = 100;
  it.each([
    [50, "within"],
    [100, "within"], // ratio exactly 1.0
    [100.01, "slightly_above"],
    [150, "slightly_above"], // exactly 1.5
    [150.01, "well_above"],
    [300, "well_above"], // exactly 3.0
    [300.01, "far_above"],
  ])("charged %d → %s", (charged, expected) => {
    expect(computeVerdict(charged, fair).verdict).toBe(expected);
  });

  it("cannot_compare when charged unknown", () => {
    expect(computeVerdict(undefined, 100).verdict).toBe("cannot_compare");
  });

  it("fair max 0 and charged > 0 → far_above with special flag", () => {
    const r = computeVerdict(200, 0);
    expect(r.verdict).toBe("far_above");
    expect(r.noSurchargeJustified).toBe(true);
    expect(r.ratio).toBeUndefined();
  });

  it("fair max 0 and charged 0 → cannot_compare", () => {
    expect(computeVerdict(0, 0).verdict).toBe("cannot_compare");
  });
});
