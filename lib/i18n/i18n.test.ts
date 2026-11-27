import { describe, expect, it } from "vitest";
import { de } from "./de";
import { en } from "./en";
import { hasGerman, translateDynamic } from "./dynamic";
import { interpolate, splitTemplate, translate, translatePlural } from "./index";
import { eur, ratioText } from "../format";
import { REQUIRED_CAVEATS } from "../calc/caveats";
import { eligibilityWarnings } from "../calc/eligibility";
import { fewMovableItemsWarning } from "../calc/berlin";
import { assembleAnalysis } from "../calc/analysis";
import { makeItem } from "../calc/testHelpers";
import { MAX_FILE_BYTES, normalizeFile } from "../files/normalize";
import { BLOCKED_MESSAGE } from "../files/fetchListing";
import { priceAll } from "../idealo/price";
import { toLeaseFacts } from "../llm/helpers";

describe("dictionaries", () => {
  it("German has exactly the English keys", () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it("every placeholder in English exists in German and vice versa", () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(names(de[k]), `placeholders of ${k}`).toEqual(names(en[k]));
    }
  });

  it("no German value is empty or still a copy of the English text where it should differ", () => {
    const sameOk = new Set(["lang.label", "status.live", "age.years", "lease.optional", "cat.sofa", "elig.no", "hero.eachMonth"]);
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(de[k].trim().length, k).toBeGreaterThan(0);
      if (en[k].length > 18 && !sameOk.has(k)) expect(de[k], `${k} looks untranslated`).not.toBe(en[k]);
    }
  });

  it("legal wording stays careful in German: no accusations or advice to withhold rent", () => {
    const all = Object.values(de).join(" ").toLowerCase();
    for (const w of ["illegal", "rechtswidrig", "abzocke", "mietminderung", "miete kürzen", "nicht zahlen", "betrug"]) {
      expect(all).not.toContain(w);
    }
  });
});

describe("translate helpers", () => {
  it("interpolates and falls back to English for unknown params", () => {
    expect(interpolate("{a} of {b}", { a: 1, b: 2 })).toBe("1 of 2");
    expect(interpolate("{a} of {b}", { a: 1 })).toBe("1 of {b}");
    expect(translate("de", "steps.compact", { n: 3 })).toBe("Schritt 3 von 5");
  });
  it("plurals", () => {
    expect(translatePlural("en", "stage.photos", 1)).toBe("Reading 1 photo…");
    expect(translatePlural("en", "stage.photos", 6)).toBe("Reading 6 photos…");
    expect(translatePlural("de", "stage.photos", 1)).toBe("1 Foto wird gelesen…");
    expect(translatePlural("de", "pricing.row.comparable", 3)).toBe("3 Vergleichsprodukte");
  });
  it("splitTemplate keeps text around placeholders", () => {
    expect(splitTemplate("a {x} b {y}", { x: 1, y: 2 })).toEqual(["a ", 1, " b ", 2]);
  });
});

describe("number formats", () => {
  it("euros and ratios per language", () => {
    expect(eur(1250)).toBe("€1,250");
    expect(eur(1250, 0, "de")).toBe("1.250 €");
    expect(eur(35.68, 2, "de")).toBe("35,68 €");
    expect(ratioText(380 / 35.68)).toBe("10.6×");
    expect(ratioText(380 / 35.68, "de")).toBe("10,6×");
  });
});

describe("engine and API messages translate", () => {
  const items = [makeItem({ id: "a", category: "sofa" })];
  it("required caveats and eligibility warnings", () => {
    for (const c of REQUIRED_CAVEATS) expect(hasGerman(c), c).toBe(true);
    const all = eligibilityWarnings({ inBerlin: "no", temporaryUse: "yes", roomInLandlordFlat: "yes", newBuild: "yes", modernised: "yes" });
    expect(all).toHaveLength(5);
    for (const w of all) expect(hasGerman(w), w).toBe(true);
  });

  it("computed warnings, including plurals", () => {
    expect(hasGerman(fewMovableItemsWarning(items)!)).toBe(true);
    const r = assembleAnalysis({ sessionId: "s", lease: { surchargeSource: "not_stated", confidence: 1 }, items: [makeItem({ id: "a", category: "sofa" }), makeItem({ id: "b", category: "desk" })], prices: [], eligibility: {}, idealoMode: "replay" });
    const unpriced = r.warnings.find((w) => w.includes("could not be priced"))!;
    expect(translateDynamic("de", unpriced)).toBe("2 Stücke konnten nicht bewertet werden und werden nicht mitgezählt.");
    expect(translateDynamic("de", "1 item could not be priced and is not counted.")).toBe("1 Stück konnte nicht bewertet werden und wird nicht mitgezählt.");
  });

  it("price notes, alone and joined", async () => {
    const sofa = makeItem({ id: "s", category: "sofa" });
    const est = await priceAll([sofa], () => {}, { search: async () => ({ results: [], source: "none" }), pickAll: async () => ({}), paceMs: 0 });
    expect(hasGerman(est.prices[0].note!)).toBe(true);
    const joined = "Check this price. Comparable products were chosen without an AI check.";
    expect(translateDynamic("de", joined)).toBe("Bitte prüfen Sie diesen Preis. Die Vergleichsprodukte wurden ohne KI-Prüfung ausgewählt.");
    expect(translateDynamic("de", "Check this price. Something we never wrote.")).toBe("Check this price. Something we never wrote.");
  });

  it("extraction warnings", () => {
    expect(toLeaseFacts({ surchargeAmount: 15, surchargePeriod: "percent", rentKind: "warm", totalRentMonthly: 1000 }).warnings.every(hasGerman)).toBe(true);
    expect(translateDynamic("de", "Part 2 of 3 could not be read. Continuing with the rest.")).toBe("Teil 2 von 3 konnte nicht gelesen werden. Wir machen mit dem Rest weiter.");
    expect(hasGerman("Possible duplicates — check the list.")).toBe(true);
  });

  it("every upload rejection reason", async () => {
    const reasons: string[] = [];
    const tryReject = async (name: string, mime: string, buf: Buffer) => {
      try { await normalizeFile(name, mime, buf); } catch (e) { reasons.push((e as Error).message); }
    };
    await tryReject("a.txt", "text/plain", Buffer.alloc(0));
    await tryReject("a.jpg", "image/jpeg", Buffer.alloc(MAX_FILE_BYTES + 1));
    await tryReject("a.mov", "video/quicktime", Buffer.from("x"));
    await tryReject("a.zip", "application/zip", Buffer.from("x"));
    await tryReject("a.exe", "application/octet-stream", Buffer.from("x"));
    await tryReject("noext", "application/octet-stream", Buffer.from("x"));
    await tryReject("a.jpg", "image/jpeg", Buffer.from("junk"));
    await tryReject("a.heic", "image/heic", Buffer.from("junk"));
    await tryReject("a.pdf", "application/pdf", Buffer.from("%PDF-1.4 junk"));
    await tryReject("a.txt", "text/plain", Buffer.from("   "));
    await tryReject("a.txt", "text/plain", Buffer.from("x".repeat(50_001)));
    expect(reasons).toHaveLength(11);
    for (const r of reasons) expect(hasGerman(r), r).toBe(true);
    expect(translateDynamic("de", reasons[4])).toContain(".exe-Dateien werden nicht unterstützt");
    expect(translateDynamic("de", reasons[10])).toContain("50.000 Zeichen");
    expect(hasGerman(BLOCKED_MESSAGE)).toBe(true);
    expect(translateDynamic("de", "Only the first 30 of 41 pages are read.")).toBe("Nur die ersten 30 von 41 Seiten werden gelesen.");
    expect(translateDynamic("de", "Limit is 25 files per session.")).toBe("Pro Sitzung sind höchstens 25 Dateien erlaubt.");
  });

  it("API and client error messages", () => {
    for (const m of [
      "The AI key is missing. Add GEMINI_API_KEY to .env.local and restart.",
      "No AI models are set. Run npm run llm:models, then restart.",
      "The AI service is busy (free-tier limit). Wait a minute, then try again.",
      "We couldn't read the files reliably. Try again, or type what's in the flat.",
      "The AI service didn't respond. Try again in a moment.",
      "Your session expired. Upload your files again.",
      "Add photos, your lease, or type what's in the flat.",
      "The app server didn't respond. Check that it is still running, then try again.",
      "Pricing stopped unexpectedly. Try again.",
      "Pricing couldn't start. Try again.",
      "Upload failed. Try again.",
      "idealo not connected — run npm run idealo:login",
      "idealo session expired — run npm run idealo:login",
      "Couldn’t be priced, not counted.",
    ]) expect(hasGerman(m), m).toBe(true);
    expect(translateDynamic("de", "idealo didn't respond (StreamableHTTPError)")).toBe("idealo hat nicht geantwortet (StreamableHTTPError)");
  });

  it("unknown text and English pass through untouched", () => {
    expect(translateDynamic("de", "Something new")).toBe("Something new");
    expect(translateDynamic("en", REQUIRED_CAVEATS[0])).toBe(REQUIRED_CAVEATS[0]);
  });
});
