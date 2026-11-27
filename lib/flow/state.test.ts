import { describe, expect, it } from "vitest";
import { initialState, reducer, restorable, toSnapshot, type FlowState } from "./state";
import { makeItem, makePrice } from "../calc/testHelpers";
import { assembleAnalysis } from "../calc/analysis";
import type { LeaseFacts } from "../types";

const lease: LeaseFacts = { totalRentMonthly: 1250, rentKind: "cold", surchargeMonthly: 380, surchargeSource: "stated_in_document", sizeSqm: 40, leaseStart: "2026-12-01", confidence: 0.9 };
const today = new Date(2026, 10, 27);

function review(): FlowState {
  const items = [makeItem({ id: "item_01", category: "sofa", label: "Sofa" }), makeItem({ id: "item_02", category: "desk", label: "Desk" })];
  return reducer(initialState("en", today), { type: "extract_ok", sessionId: "s1", lease, items, warnings: ["Possible duplicates — check the list."] });
}

describe("flow reducer", () => {
  it("extract_ok moves to review with the form, eligibility defaults and letter lease start", () => {
    const s = review();
    expect(s.step).toBe(2);
    expect(s.leaseForm).toMatchObject({ surcharge: "380", size: "40", start: "01.12.2026" });
    expect(s.eligibility.inBerlin).toBe("yes");
    expect(s.letter.fields.leaseStart).toBe("01.12.2026");
    expect(s.rentBrake.size).toBe("40");
    expect(s.notices).toHaveLength(1);
  });

  it("file placeholders resolve into server results; failures mark the chip", () => {
    let s = reducer(initialState(), { type: "files_adding", entries: [{ key: "k1", name: "a.jpg", status: "reading" }] });
    s = reducer(s, { type: "files_resolved", keys: ["k1"], sessionId: "s9", files: [{ key: "k1", name: "a.jpg", status: "ok", serverId: "f1", kind: "image" }, { key: "r1", name: "clip.mov", status: "error", message: "Videos aren't supported." }] });
    expect(s.sessionId).toBe("s9");
    expect(s.files.map((f) => f.status)).toEqual(["ok", "error"]);
    s = reducer(s, { type: "files_adding", entries: [{ key: "k2", name: "b.jpg", status: "reading" }] });
    s = reducer(s, { type: "files_failed", keys: ["k2"], message: "The app server didn't respond." });
    expect(s.files.find((f) => f.key === "k2")).toMatchObject({ status: "error", message: expect.stringContaining("didn't respond") });
  });

  it("item edits: quantity min 1, age marks user_entered, remove, add with guessed category", () => {
    let s = review();
    s = reducer(s, { type: "item_qty", id: "item_01", qty: 0 });
    expect(s.items[0].quantity).toBe(1);
    s = reducer(s, { type: "item_age", id: "item_01", years: -4 });
    expect(s.items[0]).toMatchObject({ ageYears: 0, ageSource: "user_entered" });
    s = reducer(s, { type: "item_add", label: "Bedside table" });
    expect(s.items.at(-1)).toMatchObject({ id: "item_03", category: "nightstand", included: true });
    s = reducer(s, { type: "item_add", label: "Fitted kitchen unit" });
    s = reducer(s, { type: "item_remove", id: "item_02" });
    expect(s.items.map((i) => i.id)).not.toContain("item_02");
  });

  it("choosing fitted kitchen excludes the item; changing away restores it", () => {
    let s = review();
    s = reducer(s, { type: "item_category", id: "item_01", category: "fitted_kitchen" });
    expect(s.items[0]).toMatchObject({ included: false, exclusionReason: "fitted_kitchen" });
    s = reducer(s, { type: "item_category", id: "item_01", category: "sofa" });
    expect(s.items[0].included).toBe(true);
    expect(s.items[0].exclusionReason).toBeUndefined();
  });

  it("pricing events drive per-item status; done stores the result", () => {
    let s = reducer(review(), { type: "pricing_start" });
    expect(s.step).toBe(3);
    expect(s.pricing.status).toEqual({ item_01: "queued", item_02: "queued" });
    s = reducer(s, { type: "price_event", event: { type: "item_started", itemId: "item_01", label: "Sofa" } });
    expect(s.pricing.status.item_01).toBe("searching");
    s = reducer(s, { type: "price_event", event: { type: "item_priced", itemId: "item_01", price: makePrice("item_01", 400) } });
    s = reducer(s, { type: "price_event", event: { type: "item_failed", itemId: "item_02", error: "x" } });
    s = reducer(s, { type: "price_event", event: { type: "degraded", reason: "auth" } });
    expect(s.pricing).toMatchObject({ status: { item_01: "priced", item_02: "failed" }, degraded: "auth", running: true });
    const result = assembleAnalysis({ sessionId: "s1", lease, items: s.items, prices: [makePrice("item_01", 400)], eligibility: {}, idealoMode: "replay" });
    s = reducer(s, { type: "price_event", event: { type: "done", result } });
    expect(s.result).toBe(result);
    expect(s.pricing.running).toBe(false);
  });

  it("each pricing run bumps the run counter and clears old prices", () => {
    let s = reducer(review(), { type: "pricing_start" });
    s = reducer(s, { type: "price_event", event: { type: "item_priced", itemId: "item_01", price: makePrice("item_01", 1) } });
    const run = s.pricing.run;
    s = reducer(s, { type: "pricing_start" });
    expect(s.pricing.run).toBe(run + 1);
    expect(s.pricing.prices).toEqual({});
  });

  it("report entry replays the animation", () => {
    const s = review();
    expect(reducer(s, { type: "goto", step: 4 }).reportRun).toBe(s.reportRun + 1);
  });

  it("reset returns to a clean step 1", () => {
    expect(reducer(review(), { type: "reset", locale: "de" })).toMatchObject({ step: 1, locale: "de", items: [], files: [] });
  });
});

describe("persistence snapshot", () => {
  it("never includes pasted text, file names or letter fields", () => {
    let s = review();
    s = reducer(s, { type: "text", text: "my secret lease text" });
    s = reducer(s, { type: "files_adding", entries: [{ key: "k", name: "my-lease.pdf", status: "ok" }] });
    s = reducer(s, { type: "letter_field", key: "tenantName", value: "Max Mustermann" });
    const json = JSON.stringify(toSnapshot(s));
    expect(json).not.toContain("secret lease text");
    expect(json).not.toContain("my-lease.pdf");
    expect(json).not.toContain("Max Mustermann");
  });

  it("pricing in flight restores to review; result steps need a result", () => {
    const s = reducer(review(), { type: "pricing_start" });
    expect(toSnapshot(s).step).toBe(2);
    expect(restorable(toSnapshot(review()))).toBe(true);
    expect(restorable({ ...toSnapshot(review()), step: 4 })).toBe(false);
    expect(restorable(undefined)).toBe(false);
    expect(restorable({ ...toSnapshot(initialState()) })).toBe(false);
  });
});
