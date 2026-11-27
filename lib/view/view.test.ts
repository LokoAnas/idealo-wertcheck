import { describe, expect, it } from "vitest";
import { applyLeaseForm, defaultEligibility, leaseToForm, notCountedItems, reviewItems } from "./review";
import { applyItemEdit, reportView } from "./report";
import { pricingRows } from "./pricing";
import { guessCategory } from "./categories";
import { statusFromHealth } from "./status";
import { assembleAnalysis } from "../calc/analysis";
import { makeItem, makePrice } from "../calc/testHelpers";
import type { LeaseFacts } from "../types";

const lease: LeaseFacts = { totalRentMonthly: 1250, rentKind: "cold", surchargeMonthly: 380, surchargeSource: "stated_in_document", sizeSqm: 40, leaseStart: "2026-12-01", confidence: 0.9 };

describe("review mappers", () => {
  const items = [
    makeItem({ id: "a", category: "sofa", label: "Sofa", condition: "good", confidence: 0.4 }),
    makeItem({ id: "b", category: "fridge", label: "Fridge", ageYears: 3, ageSource: "label_date" }),
    makeItem({ id: "k", category: "fitted_kitchen", label: "Kitchen", included: false, exclusionReason: "fitted_kitchen" }),
  ];
  it("rows hide system exclusions; ages show their source; low confidence is flagged", () => {
    const rows = reviewItems(items);
    expect(rows.map((r) => r.id)).toEqual(["a", "b"]);
    expect(rows[0]).toMatchObject({ condition: "good", ageYears: 3, ageSource: "condition_estimate", lowConfidence: true });
    expect(rows[1]).toMatchObject({ ageYears: 3, ageSource: "label_date", lowConfidence: false });
  });
  it("fitted kitchen goes to Not counted with its reason key", () => {
    expect(notCountedItems(items)).toEqual([{ id: "k", label: "Kitchen", reason: "fitted_kitchen" }]);
  });
  it("eligibility defaults: Berlin yes, temporary-use hint carried over", () => {
    expect(defaultEligibility()).toMatchObject({ inBerlin: "yes", temporaryUse: "unknown", newBuild: "unknown" });
    expect(defaultEligibility({ temporaryUseHint: true }).temporaryUse).toBe("yes");
  });
});

describe("lease form", () => {
  it("round trip keeps stated source when untouched", () => {
    const form = leaseToForm(lease);
    expect(form).toMatchObject({ surcharge: "380", period: "month", totalRent: "1250", rentKind: "cold", size: "40", start: "01.12.2026" });
    const { lease: out } = applyLeaseForm(form, lease);
    expect(out.surchargeMonthly).toBe(380);
    expect(out.surchargeSource).toBe("stated_in_document");
  });
  it("typing a different amount marks it user_entered; week and percent normalize", () => {
    const f = leaseToForm(lease);
    expect(applyLeaseForm({ ...f, surcharge: "300" }, lease).lease).toMatchObject({ surchargeMonthly: 300, surchargeSource: "user_entered" });
    expect(applyLeaseForm({ ...f, surcharge: "90", period: "week" }, lease).lease.surchargeMonthly).toBeCloseTo(390);
    expect(applyLeaseForm({ ...f, surcharge: "10", period: "percent" }, lease).lease.surchargeMonthly).toBe(125);
  });
  it("percent needs a cold base rent: hint instead of a wrong number", () => {
    const r = applyLeaseForm({ ...leaseToForm(lease), surcharge: "10", period: "percent", rentKind: "warm" }, lease);
    expect(r.lease.surchargeMonthly).toBeUndefined();
    expect(r.lease.surchargeSource).toBe("not_stated");
    expect(r.hints.surcharge).toBe("hint.pctNeedsRent");
  });
  it("empty surcharge → not_stated (letter becomes the main action)", () => {
    expect(applyLeaseForm({ ...leaseToForm(lease), surcharge: "" }, lease).lease.surchargeSource).toBe("not_stated");
  });
  it("bad input gets a hint, not a crash", () => {
    const r = applyLeaseForm({ ...leaseToForm(lease), surcharge: "abc", start: "1.12" }, lease);
    expect(r.hints).toEqual({ surcharge: "hint.number", start: "hint.date" });
  });
});

describe("pricing rows", () => {
  const items = [makeItem({ id: "a", category: "sofa", label: "Sofa" }), makeItem({ id: "b", category: "desk", label: "Desk" }), makeItem({ id: "c", category: "rug", label: "Rug" }), makeItem({ id: "x", category: "lamp", included: false })];
  it("maps status and price kinds; skips uncounted items", () => {
    const rows = pricingRows(
      items,
      { a: "priced", b: "priced", c: "searching" },
      { a: { ...makePrice("a", 399), matches: [{ productName: "p", price: 399, productRefFetchedAt: "" }] }, b: { ...makePrice("b", 130), status: "fallback" } },
    );
    expect(rows.map((r) => r.status)).toEqual(["done", "estimate", "searching"]);
    expect(rows[0]).toMatchObject({ matches: 1, price: 399 });
  });
});

describe("report view + edits", () => {
  const items = [
    makeItem({ id: "a", category: "sofa", label: "Sofa" }),
    makeItem({ id: "b", category: "desk", label: "Desk", ageYears: 2, ageSource: "label_date" }),
    makeItem({ id: "c", category: "chair", label: "Chair", quantity: 2 }),
    makeItem({ id: "k", category: "fitted_kitchen", label: "Kitchen", included: false, exclusionReason: "fitted_kitchen" }),
  ];
  const prices = [
    { ...makePrice("a", 400), matches: [{ productName: "x", price: 400, url: "https://idealo.test/a", productRefFetchedAt: "" }] },
    { ...makePrice("b", 100), status: "fallback" as const },
    makePrice("c", 50),
  ];
  const result = assembleAnalysis({ sessionId: "s", lease, items, prices, eligibility: {}, idealoMode: "replay" });
  const view = reportView(result, { rentPerSqm: "", size: "" });

  it("rows carry price kind, link, age text and values", () => {
    expect(view.items.map((i) => i.priceKind)).toEqual(["idealo", "estimate", "idealo", "idealo"]);
    expect(view.items[0]).toMatchObject({ url: "https://idealo.test/a", ageYears: 3, ageSource: "default", valueNew: 400 });
    expect(view.items[1]).toMatchObject({ ageYears: 2, ageSource: "label_date" });
    expect(view.items[2]).toMatchObject({ qty: 2, valueNew: 100 });
    expect(view.items[3]).toMatchObject({ included: false, notCountedReason: "fitted_kitchen" });
  });
  it("totals and fair maximum match the engine", () => {
    expect(view.totals.newPrice).toBe(400 + 100 + 100);
    expect(view.fairNew).toBeCloseTo(12);
    expect(view.charged).toBe(380);
    expect(view.overNew).toBeCloseTo(368);
    expect(view.noSurchargeJustified).toBe(false);
  });
  it("rent brake: size defaults from the lease; allowed only with a rent per m²", () => {
    expect(view.rentBrake).toMatchObject({ available: true, size: "40", allowed: null });
    expect(reportView(result, { rentPerSqm: "10", size: "" }).rentBrake.allowed).toBeCloseTo(10 * 40 * 1.1 + 12);
    expect(reportView({ ...result, lease: { ...lease, rentKind: "warm" } }, { rentPerSqm: "10", size: "" }).rentBrake.available).toBe(false);
  });
  it("manual price and age edits carry their markers", () => {
    const edited = applyItemEdit(applyItemEdit(result, "a", { newPrice: 1000 }), "a", { ageYears: 5 });
    expect(edited.prices.find((p) => p.itemId === "a")).toMatchObject({ status: "manual", newPriceEach: 1000, matches: [] });
    expect(edited.items.find((i) => i.id === "a")).toMatchObject({ ageYears: 5, ageSource: "user_entered" });
    expect(reportView(edited, { rentPerSqm: "", size: "" }).items[0]).toMatchObject({ edited: true, priceKind: "manual" });
  });
  it("fair maximum 0 with a surcharge flags the special message", () => {
    const none = assembleAnalysis({ sessionId: "s", lease, items: items.map((i) => ({ ...i, included: false })), prices, eligibility: {}, idealoMode: "replay" });
    expect(reportView(none, { rentPerSqm: "", size: "" }).noSurchargeJustified).toBe(true);
  });
});

describe("helpers", () => {
  it("guessCategory handles English and German", () => {
    expect(guessCategory("Bedside table")).toBe("nightstand");
    expect(guessCategory("Kühlschrank")).toBe("fridge");
    expect(guessCategory("Grey couch")).toBe("sofa");
    expect(guessCategory("Mattress 140")).toBe("mattress");
    expect(guessCategory("Bücherwagen")).toBe("other");
  });
  it("status badge mapping, including the AI key and models", () => {
    const base = {
      llm: { provider: "gemini" as const, keyPresent: true, modelsConfigured: true, modelVision: "v", modelFast: "f" },
      idealo: { mode: "live" as const, tokenPresent: true, hasRefreshToken: true, accessTokenExpired: false, toolsListed: true, toolNames: [], session: { loginRequired: false, keepAlive: true, autoLogin: "off" as const }, usage: { used: 10, budget: 500 } },
    };
    expect(statusFromHealth({ ...base, status: "live" }).state).toBe("live");
    expect(statusFromHealth({ ...base, status: "live_budget_warning" }).state).toBe("warn");
    expect(statusFromHealth({ ...base, status: "replay" }).state).toBe("replay");
    expect(statusFromHealth({ ...base, status: "not_connected", idealo: { ...base.idealo, tokenPresent: false } }).labelKey).toBe("status.notConnected");
    expect(statusFromHealth(undefined).state).toBe("offline");

    // no key: badge says so, even when idealo is live or in saved-prices mode
    const noKey = { ...base, llm: { ...base.llm, keyPresent: false } };
    expect(statusFromHealth({ ...noKey, status: "live" })).toMatchObject({ state: "noai", labelKey: "status.noAi", titleKey: "status.title.noAi" });
    expect(statusFromHealth({ ...noKey, status: "replay" }).state).toBe("noai");
    // key but no models
    expect(statusFromHealth({ ...base, llm: { ...base.llm, modelsConfigured: false }, status: "live" })).toMatchObject({ state: "noai", labelKey: "status.noModels" });
    // a login that can't be refreshed silently says so
    expect(statusFromHealth({ ...base, status: "not_connected", idealo: { ...base.idealo, session: { ...base.idealo.session, loginRequired: true } } }).labelKey).toBe("status.loginNeeded");
    // a broken idealo connection is shown first
    expect(statusFromHealth({ ...noKey, status: "not_connected" }).state).toBe("offline");
  });
});
