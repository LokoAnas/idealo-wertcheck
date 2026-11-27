import { describe, expect, it } from "vitest";
import { categoriesNeedingMerge, combineLease, combineMembers, planBatches, toItem, toLeaseFacts, validGroups } from "./helpers";
import type { ExtractedItem } from "./schemas";
import type { InputFile } from "../types";

const ex = (over: Partial<ExtractedItem> & { file: string }): ExtractedItem => ({
  category: "sofa", label: "sofa", attributes: {}, quantity: 1, condition: "good",
  ageSource: "default", evidence: [{ fileId: over.file }], confidence: 0.8, isBuiltIn: false, ...over,
});
const f = (id: string, kind: InputFile["kind"]): InputFile => ({ id, kind, originalName: id, mimeType: "x", payload: "", warnings: [] });

describe("batching", () => {
  it("images in groups of 10; documents and text go with the first batch", () => {
    const files = [f("p", "pdf"), ...Array.from({ length: 23 }, (_, i) => f(`i${i}`, "image"))];
    const b = planBatches(files);
    expect(b.map((x) => x.length)).toEqual([11, 10, 3]);
    expect(b[0][0].id).toBe("p");
  });
  it("text-only input is one batch", () => expect(planBatches([f("pasted", "text")])).toHaveLength(1));
});

describe("merge helpers", () => {
  it("only categories with entries from several files need a decision", () => {
    const need = categoriesNeedingMerge([ex({ file: "a" }), ex({ file: "b" }), ex({ file: "a", category: "desk" }), ex({ file: "a", category: "desk" })]);
    expect([...need.keys()]).toEqual(["sofa"]); // desk entries come from one file only
  });
  it("quantity is the max across files, not the sum; evidence and attributes are unioned", () => {
    const m = combineMembers([ex({ file: "a", quantity: 4 }), ex({ file: "b", quantity: 3, attributes: { color: "grey" } })]);
    expect(m.quantity).toBe(4);
    expect(m.attributes.color).toBe("grey");
    expect(m.evidence.map((e) => e.fileId).sort()).toEqual(["a", "b"]);
  });
  it("the better age source wins", () => {
    expect(combineMembers([ex({ file: "a", ageYears: 5, ageSource: "condition_estimate" }), ex({ file: "b", ageYears: 2, ageSource: "label_date" })]))
      .toMatchObject({ ageYears: 2, ageSource: "label_date" });
  });
  it("a valid partition uses every index exactly once", () => {
    expect(validGroups([{ members: [0] }, { members: [1] }], 2)).toBe(true);
    expect(validGroups([{ members: [0] }], 2)).toBe(false);
    expect(validGroups([{ members: [0, 0] }], 2)).toBe(false);
  });
  it("fitted kitchen becomes an excluded item with a reason", () => {
    expect(toItem(ex({ file: "a", category: "fitted_kitchen" }), "item_01")).toMatchObject({ included: false, exclusionReason: "fitted_kitchen" });
    expect(toItem(ex({ file: "a", quantity: 2.4 }), "item_02")).toMatchObject({ included: true, quantity: 2 });
  });
});

describe("lease facts", () => {
  it("normalizes per week and flags percent without a cold base rent", () => {
    expect(toLeaseFacts({ surchargeAmount: 90, surchargePeriod: "week", confidence: 0.9 }).lease).toMatchObject({ surchargeSource: "stated_in_document" });
    expect(toLeaseFacts({ surchargeAmount: 90, surchargePeriod: "week" }).lease.surchargeMonthly).toBeCloseTo(390);
    const pct = toLeaseFacts({ surchargeAmount: 15, surchargePeriod: "percent", rentKind: "warm", totalRentMonthly: 1000 });
    expect(pct.lease.surchargeMonthly).toBeUndefined();
    expect(pct.warnings).toHaveLength(1);
    expect(toLeaseFacts({ surchargeAmount: 15, surchargePeriod: "percent", rentKind: "cold", totalRentMonthly: 1000 }).lease.surchargeMonthly).toBe(150);
  });
  it("not_stated when no number is given", () => {
    expect(toLeaseFacts({ surchargeOriginal: "Möblierung inklusive" }).lease.surchargeSource).toBe("not_stated");
  });
  it("combineLease: higher-confidence batch wins, gaps are filled", () => {
    const l = combineLease([{ sizeSqm: 38, confidence: 0.4 }, { sizeSqm: 40, district: "Neukölln", confidence: 0.9 }]);
    expect(l).toMatchObject({ sizeSqm: 40, district: "Neukölln" });
  });
});
