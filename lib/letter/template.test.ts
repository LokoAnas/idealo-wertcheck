import { describe, expect, it } from "vitest";
import { defaultLetterFields, letterBlocks, letterText, PERSONAL_FIELDS } from "./template";
import { allowedColdRent } from "../calc/rentBrake";

const fields = { landlordName: "Frau Beispiel", signature: "M. Mustermann", flatAddress: "Hauptstr. 1, 12043 Berlin", leaseStart: "01.12.2026", deadline: "25.12.2026", tenantName: "Max Mustermann" };

describe("letter", () => {
  it("German letter follows SPEC §6.8", () => {
    const t = letterText("de", fields);
    expect(t).toContain("Betreff: Auskunftsverlangen gemäß § 556g Abs. 3 BGB – Möblierungszuschlag");
    expect(t).toContain("Sehr geehrte/r Frau Beispiel,");
    expect(t).toContain("(Mietbeginn: 01.12.2026)");
    expect(t).toContain("1. die Höhe des in der Miete enthaltenen Möblierungszuschlags und dessen Berechnung,");
    expect(t).toContain("3. die Höhe der Nettokaltmiete ohne Möblierung.");
    expect(t).toContain("bis zum 25.12.2026 in Textform.");
    expect(t).toMatch(/Mit freundlichen Grüßen\n\n\nMax Mustermann$/);
  });

  it("English translation has the same structure", () => {
    const t = letterText("en", fields);
    expect(t).toContain("§ 556g (3) BGB");
    expect(t).toContain("by 25.12.2026.");
    expect(letterBlocks("en").length).toBe(letterBlocks("de").length);
  });

  it("empty fields show bracketed placeholders, never 'undefined'", () => {
    const t = letterText("de", { ...fields, landlordName: "", tenantName: " " });
    expect(t).toContain("Sehr geehrte/r [Name Vermieter/in],");
    expect(t).toContain("[Ihr Name]");
    expect(t).not.toContain("undefined");
  });

  it("never asks for or states legal conclusions: no complaint wording", () => {
    const t = letterText("de", fields).toLowerCase();
    for (const w of ["rüge", "zurückhalt", "mietminderung", "klage"]) expect(t).not.toContain(w);
  });

  it("prefills lease start and a 28-day deadline", () => {
    const d = defaultLetterFields({ leaseStart: "2026-12-01" }, new Date(2026, 10, 27));
    expect(d).toMatchObject({ leaseStart: "01.12.2026", deadline: "25.12.2026", landlordName: "", tenantName: "", signature: "" });
  });

  it("personal fields are the ones that identify people, signature included", () => {
    expect([...PERSONAL_FIELDS].sort()).toEqual(["flatAddress", "landlordName", "signature", "tenantName"]);
  });

  it("has a signature block between the closing and the printed name, in both languages", () => {
    for (const lang of ["de", "en"] as const) {
      const kinds = letterBlocks(lang).map((b) => b.kind);
      expect(kinds.slice(-3)).toEqual(["p", "signature", "p"]);
    }
    expect(letterBlocks("de").find((b) => b.kind === "signature")).toMatchObject({ placeholder: "Hier unterschreiben" });
  });

  it("plain text leaves room to sign instead of printing the handwriting text", () => {
    const t = letterText("de", fields);
    expect(t).not.toContain("M. Mustermann");
    expect(t).toContain("Grüßen\n\n\nMax Mustermann");
  });
});

describe("rent brake", () => {
  it("rough upper limit = rent/m² × size × 1.10 + guideline maximum", () => {
    expect(allowedColdRent(10, 40, 35.68)).toBeCloseTo(475.68, 2);
  });
  it("undefined without usable inputs", () => {
    expect(allowedColdRent(0, 40, 10)).toBeUndefined();
    expect(allowedColdRent(10, NaN, 10)).toBeUndefined();
  });
});

describe("'Ask before you sign' message (EXTENSION_SPEC §4.6)", () => {
  const f = { landlordName: "", signature: "", flatAddress: "", leaseStart: "", deadline: "", tenantName: "Max Mustermann" };

  it("German text is the spec's, with only the name as a field", async () => {
    const { messageText, messageBlocks } = await import("./template");
    const t = messageText("de", f);
    expect(t).toBe(
      "Guten Tag,\n\nvielen Dank für Ihr Angebot. Bevor ich mich entscheide, hätte ich eine Frage zur Möblierung: Wie hoch ist der in der Miete enthaltene Möblierungszuschlag, und wie wurde er berechnet? Eine kurze Aufstellung der mitvermieteten Einrichtungsgegenstände mit Anschaffungsjahr würde mir sehr helfen.\n\nMit freundlichen Grüßen\nMax Mustermann",
    );
    const fields = messageBlocks("de").flatMap((b) => (b.kind === "p" ? b.segments : [])).filter((s) => typeof s !== "string");
    expect(fields).toHaveLength(1);
  });

  it("is polite, not a demand: no legal basis, no deadline, no signature block", async () => {
    const { messageBlocks, messageText } = await import("./template");
    for (const lang of ["de", "en"] as const) {
      expect(messageBlocks(lang).some((b) => b.kind === "signature")).toBe(false);
      const t = messageText(lang, f).toLowerCase();
      for (const w of ["556g", "bgb", "frist", "deadline", "rüge", "klage"]) expect(t).not.toContain(w);
    }
  });

  it("English translation and placeholders", async () => {
    const { messageText } = await import("./template");
    expect(messageText("en", f)).toContain("thank you for your offer");
    expect(messageText("en", { ...f, tenantName: "" })).toContain("[your name]");
  });

  it("the formal letter's text is unchanged by the new kind parameter", async () => {
    const { letterText } = await import("./template");
    expect(letterText("de", f)).toBe(letterText("de", f, "letter"));
    expect(letterText("de", f)).toContain("Auskunftsverlangen gemäß § 556g Abs. 3 BGB");
  });
});
