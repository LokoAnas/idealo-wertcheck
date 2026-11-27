import { describe, expect, it } from "vitest";
import { STAGING_PARTIAL_NOTICE, STAGING_SKIP_NOTICE, STUDENT_NOTICE, decideListing, dropStagedItems, listingNotices, withoutDuplicates } from "./decide";
import { TEMPORARY_USE_CAVEAT } from "../calc/eligibility";
import { makeItem } from "../calc/testHelpers";

const base = { text: "Möblierte Wohnung in Berlin", stagingHints: [], stagedFileIds: [], temporaryUseHints: [] };

describe("staging decision table (EXTENSION_SPEC §4.5)", () => {
  it("no staging: nothing changes", () => {
    expect(decideListing(base).stagingMode).toBe("none");
  });
  it("staging hints + not furnished → skip the check", () => {
    expect(decideListing({ ...base, text: "Leere Wohnung in Berlin", stagingHints: ["Home Staging"] })).toMatchObject({ stagingMode: "skip", furnished: false });
  });
  it("staging hints + furnished → partial: count only unstaged photos and the text", () => {
    expect(decideListing({ ...base, stagingHints: ["Home Staging"] })).toMatchObject({ stagingMode: "partial", furnished: true });
  });
  it("no hints but the model marked photos staged → same rules", () => {
    expect(decideListing({ ...base, stagedFileIds: ["f1"] }).stagingMode).toBe("partial");
    expect(decideListing({ ...base, text: "Leer", stagedFileIds: ["f1"] }).stagingMode).toBe("skip");
  });
  it("reads Berlin from the listing text; otherwise the panel will ask", () => {
    expect(decideListing(base).inBerlin).toBe("yes");
    expect(decideListing({ ...base, text: "Möbliert in Hamburg" }).inBerlin).toBe("unknown");
  });
  it("temporary use and student housing", () => {
    expect(decideListing({ ...base, temporaryUseHints: ["befristet"] })).toMatchObject({ temporaryUse: true, studentHousing: false });
    expect(decideListing({ ...base, temporaryUseHints: ["Semester"] })).toMatchObject({ temporaryUse: true, studentHousing: true });
    expect(decideListing(base)).toMatchObject({ temporaryUse: false, studentHousing: false });
  });
});

describe("never value furniture that isn't there", () => {
  const sofa = makeItem({ id: "a", category: "sofa", evidence: [{ fileId: "staged1" }] });
  const bed = makeItem({ id: "b", category: "bed_frame", evidence: [{ fileId: "staged1" }, { fileId: "real1" }] });
  const text = makeItem({ id: "c", category: "desk", evidence: [{ fileId: "listing" }] });
  const kitchen = makeItem({ id: "k", category: "fitted_kitchen", evidence: [{ fileId: "staged1" }] });

  it("drops items seen only in staged photos; keeps those with another source", () => {
    const { items, dropped } = dropStagedItems([sofa, bed, text], ["staged1"], "Möbliert");
    expect(items.map((i) => i.id)).toEqual(["b", "c"]);
    expect(dropped).toBe(1);
  });
  it("a fitted kitchen only seen in staged photos survives only if the text mentions an Einbauküche", () => {
    expect(dropStagedItems([kitchen], ["staged1"], "Möbliert").items).toHaveLength(0);
    expect(dropStagedItems([kitchen], ["staged1"], "Mit Einbauküche").items).toHaveLength(1);
  });
  it("with no staged photos nothing is touched", () => {
    expect(dropStagedItems([sofa], [], "").items).toEqual([sofa]);
  });
  it("items without any evidence are kept", () => {
    expect(dropStagedItems([makeItem({ id: "x", category: "rug" })], ["staged1"], "").items).toHaveLength(1);
  });
});

describe("notices", () => {
  const ctx = (over = {}) => ({ furnished: true, stagingMode: "none" as const, stagedFileIds: [], temporaryUse: false, studentHousing: false, inBerlin: "yes" as const, ...over });
  it("skip / partial / temporary use / student", () => {
    expect(listingNotices(ctx({ stagingMode: "skip" }))).toEqual([STAGING_SKIP_NOTICE]);
    expect(listingNotices(ctx({ stagingMode: "partial" }))).toEqual([STAGING_PARTIAL_NOTICE]);
    expect(listingNotices(ctx({ temporaryUse: true }))).toEqual([TEMPORARY_USE_CAVEAT]);
    expect(listingNotices(ctx({ temporaryUse: true, studentHousing: true }))).toEqual([TEMPORARY_USE_CAVEAT, STUDENT_NOTICE]);
    expect(listingNotices(ctx())).toEqual([]);
  });
  it("the temporary-use caveat isn't shown twice when the answer is already 'yes'", () => {
    expect(withoutDuplicates([TEMPORARY_USE_CAVEAT, STUDENT_NOTICE], { temporaryUse: "yes" })).toEqual([STUDENT_NOTICE]);
    expect(withoutDuplicates([TEMPORARY_USE_CAVEAT], { temporaryUse: "unknown" })).toEqual([TEMPORARY_USE_CAVEAT]);
  });
  it("the wording is the spec's", () => {
    expect(STAGING_SKIP_NOTICE).toBe("These photos appear to be virtually staged. The furniture shown may not be included in the flat.");
    expect(STAGING_PARTIAL_NOTICE).toBe("Some photos appear to be virtually staged. We only counted furniture from the other photos and the description.");
    expect(STUDENT_NOTICE).toBe("Student residences can be exempt from parts of rent regulation.");
  });
});
