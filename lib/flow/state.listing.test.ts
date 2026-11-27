import { describe, expect, it } from "vitest";
import { fromSavedState, initialState, reducer, toSavedState, type FlowState } from "./state";
import { makeItem } from "../calc/testHelpers";
import { assembleAnalysis } from "../calc/analysis";
import { SessionStateSchema } from "../session/schema";
import type { LeaseFacts } from "../types";

const lease: LeaseFacts = { totalRentMonthly: 1250, rentKind: "cold", surchargeSource: "not_stated", sizeSqm: 40, confidence: 0.9 };
const items = [makeItem({ id: "item_01", category: "sofa", label: "Sofa" })];
const ctx = { furnished: true, stagingMode: "partial" as const, stagedFileIds: ["p1"], temporaryUse: true, studentHousing: false, inBerlin: "unknown" as const };
const today = new Date(2026, 10, 27);
const extracted = (over = {}): FlowState =>
  reducer(initialState("en", today), { type: "extract_ok", sessionId: "s1", lease, items, warnings: [], context: ctx, fileNotes: { p1: "staged" }, ...over });

describe("listing flow state", () => {
  it("a listing: Berlin comes from the text (ask if unclear), temporary use is preselected 'Not sure'", () => {
    const s = extracted();
    expect(s.eligibility).toMatchObject({ inBerlin: "unknown", temporaryUse: "unknown" });
    expect(s.listingContext).toEqual(ctx);
    expect(s.fileNotes).toEqual({ p1: "staged" });
    expect(extracted({ context: { ...ctx, inBerlin: "yes" } }).eligibility.inBerlin).toBe("yes");
  });

  it("the website path is untouched: Berlin assumed yes, no listing fields", () => {
    const s = reducer(initialState("en", today), { type: "extract_ok", sessionId: "s", lease, items, warnings: [] });
    expect(s.eligibility.inBerlin).toBe("yes");
    expect(s.listingContext).toBeUndefined();
  });

  it("skipped (staged, not furnished) leaves an empty list; 'check anyway' goes to the manual editor", () => {
    const s = extracted({ items: [], skipped: true });
    expect(s.skipped).toBe(true);
    const manual = reducer(s, { type: "manual_items" });
    expect(manual).toMatchObject({ skipped: false, step: 2 });
    const added = reducer(manual, { type: "item_add", label: "Sofa" });
    expect(added.items).toHaveLength(1);
  });

  it("the letter kind: open_letter sets it and the step; letter_kind switches", () => {
    const s = reducer(extracted(), { type: "open_letter", kind: "letter" });
    expect(s).toMatchObject({ step: 5, letter: { kind: "letter" } });
    expect(reducer(s, { type: "letter_kind", kind: "message" }).letter.kind).toBe("message");
    expect(initialState().letter.kind).toBe("message");
  });

  it("'signed' lives in the lease form and defaults to unanswered", () => {
    const s = extracted();
    expect(s.leaseForm.signed).toBe("");
    expect(reducer(s, { type: "lease_form", patch: { signed: "yes" } }).leaseForm.signed).toBe("yes");
  });
});

describe("saved server state", () => {
  it("round-trips and passes the server's schema", () => {
    let s = extracted();
    s = reducer(s, { type: "lease_form", patch: { surcharge: "380", signed: "no" } });
    const result = assembleAnalysis({ sessionId: "s1", lease, items, prices: [], eligibility: {}, idealoMode: "replay" });
    s = reducer(s, { type: "result", result });
    const saved = toSavedState(s);
    expect(SessionStateSchema.safeParse(saved).success).toBe(true);
    const back = fromSavedState(SessionStateSchema.parse(saved));
    expect(back).toMatchObject({ step: 2, leaseForm: { surcharge: "380", signed: "no" }, listingContext: ctx });
    expect(back.result?.sessionId).toBe("s1");
  });

  it("never includes letter fields, file names or pasted text", () => {
    let s = extracted();
    s = reducer(s, { type: "letter_field", key: "tenantName", value: "Max Mustermann" });
    s = reducer(s, { type: "letter_field", key: "signature", value: "Max" });
    s = reducer(s, { type: "text", text: "my secret lease text" });
    const json = JSON.stringify(toSavedState(s));
    for (const secret of ["Mustermann", "secret lease text"]) expect(json).not.toContain(secret);
  });

  it("resumes at the result when there is one, else the review; never in the middle of pricing or the letter", () => {
    const result = assembleAnalysis({ sessionId: "s1", lease, items, prices: [], eligibility: {}, idealoMode: "replay" });
    expect(fromSavedState({ items, step: 3 }).step).toBe(2);
    expect(fromSavedState({ items, result, step: 5 }).step).toBe(4);
    expect(fromSavedState({ items, result, step: 4 }).step).toBe(4);
    expect(fromSavedState({}).step).toBe(1);
  });

  it("an older save without 'signed' still loads", () => {
    const old = { items, leaseForm: { surcharge: "", period: "month" as const, totalRent: "", rentKind: "unknown" as const, size: "", start: "" } };
    const parsed = SessionStateSchema.parse(old);
    expect(fromSavedState(parsed).leaseForm?.signed).toBe("");
  });
});
