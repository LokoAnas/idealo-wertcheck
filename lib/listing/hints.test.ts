import { describe, expect, it } from "vitest";
import {
  FURNISHED_PHRASES, STAGING_PHRASES, STUDENT_PHRASES, TEMPORARY_USE_PHRASES,
  findPhrases, findStagingHints, findTemporaryUseHints, hasFurnishedWords, hasStudentWords,
} from "./hints";

describe("phrase lists (EXTENSION_SPEC §4.5, §5.3)", () => {
  it("have the specified phrases", () => {
    expect(STAGING_PHRASES).toHaveLength(14);
    expect(TEMPORARY_USE_PHRASES).toHaveLength(13);
    expect(STAGING_PHRASES).toContain("künstlicher Intelligenz bearbeitet");
    expect(TEMPORARY_USE_PHRASES).toContain("akademisches Jahr");
  });

  it.each([...STAGING_PHRASES])("finds staging phrase %s, in any case", (p) => {
    expect(findStagingHints(`Foto: ${p.toUpperCase()} – Wohnzimmer`)).toContain(p);
  });
  it.each([...TEMPORARY_USE_PHRASES])("finds temporary-use phrase %s", (p) => {
    expect(findTemporaryUseHints(`Mietdauer: ${p}`)).toContain(p);
  });

  it("'unbefristet' (open-ended) is not 'befristet'", () => {
    expect(findTemporaryUseHints("Unbefristeter Mietvertrag, unbefristet")).not.toContain("befristet");
    expect(findTemporaryUseHints("Befristet bis März")).toContain("befristet");
    expect(findTemporaryUseHints("befristet und unbefristet")).toContain("befristet");
  });

  it("returns each phrase once, in list order", () => {
    expect(findStagingHints("Home Staging, Home Staging und Symbolbild")).toEqual(["Home Staging", "Symbolbild"]);
  });

  it("finds nothing in ordinary text", () => {
    const t = "Helle 2-Zimmer-Wohnung mit Balkon, 55 m², Kaltmiete 900 €";
    expect(findStagingHints(t)).toEqual([]);
    expect(findTemporaryUseHints(t)).toEqual([]);
    expect(hasFurnishedWords(t)).toBe(false);
  });

  it("furnished words", () => {
    for (const p of FURNISHED_PHRASES) expect(hasFurnishedWords(`Wohnung ${p}`)).toBe(true);
    expect(hasFurnishedWords("Teilmöbliert")).toBe(true); // substring match on purpose: "teilmöbliert" is furnished wording too
  });

  it("student housing is a subset of the temporary-use phrases", () => {
    for (const s of STUDENT_PHRASES) expect(TEMPORARY_USE_PHRASES).toContain(s);
    expect(hasStudentWords(["auf Zeit"])).toBe(false);
    expect(hasStudentWords(["auf Zeit", "Studentenapartment"])).toBe(true);
    expect(hasStudentWords(["semester"])).toBe(true);
  });

  it("findPhrases escapes regex characters", () => {
    expect(findPhrases("a (b) c", ["(b)"])).toEqual(["(b)"]);
  });
});
