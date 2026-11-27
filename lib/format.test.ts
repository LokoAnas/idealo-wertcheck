import { describe, expect, it } from "vitest";
import { deDatePlusDays, deToIso, eur, isoToDe, parseNumberInput, ratioText } from "./format";

describe("format", () => {
  it("eur", () => {
    expect(eur(1250)).toBe("€1,250");
    expect(eur(35.68, 2)).toBe("€35.68");
    expect(eur(0)).toBe("€0");
  });
  it("ratio is rounded down so it never overstates", () => {
    expect(ratioText(380 / 35.68)).toBe("10.6×"); // 10.65…
    expect(ratioText(1)).toBe("1.0×");
    expect(ratioText(2.99)).toBe("2.9×");
  });
  it("dates", () => {
    expect(isoToDe("2026-12-01")).toBe("01.12.2026");
    expect(isoToDe(undefined)).toBe("");
    expect(deToIso("1.12.2026")).toBe("2026-12-01");
    expect(deToIso("31.02.2026")).toBeUndefined();
    expect(deToIso("nonsense")).toBeUndefined();
  });
  it("deadline = today + 28 days, DD.MM.YYYY", () => {
    expect(deDatePlusDays(28, new Date(2026, 10, 27))).toBe("25.12.2026");
    expect(deDatePlusDays(28, new Date(2026, 11, 20))).toBe("17.01.2027");
  });
  it.each([
    ["380", 380], ["380,50", 380.5], ["1.250,00", 1250], ["1,250.00", 1250], ["€ 1.250", 1250], ["12.5", 12.5],
  ])("parseNumberInput %s", (raw, v) => expect(parseNumberInput(raw)).toBe(v));
  it.each([[""], ["abc"], ["-5"]])("parseNumberInput rejects %s", (raw) => expect(parseNumberInput(raw)).toBeUndefined());
});
