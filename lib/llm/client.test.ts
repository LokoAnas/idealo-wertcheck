import { ApiError } from "@google/genai";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BACKOFF_MS,
  MAX_PARALLEL_CALLS,
  MissingApiKeyError,
  ModelNotConfiguredError,
  RateLimitError,
  StructuredOutputError,
  _setForTests,
  extractFindings,
  mergeDuplicates,
  pickComparables,
  toResponseSchema,
} from "./client";
import { EXTRACTION_SYSTEM_PROMPT } from "./prompts";
import { FindingsSchema, type ExtractedItem } from "./schemas";
import { makeItem } from "../calc/testHelpers";
import type { InputFile } from "../types";

// A fake of the SDK surface we use: models.generateContent. No network.
const gen = vi.fn();
const slept: number[] = [];
const reply = (obj: unknown) => ({ text: JSON.stringify(obj) });
const findings = (over = {}) => ({ lease: {}, items: [], imageNotes: [], ...over });
const rateLimit = () => new ApiError({ status: 429, message: JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED" } }) });

const file = (id: string, kind: InputFile["kind"], payload = "xx"): InputFile => ({ id, kind, originalName: `${id}.x`, mimeType: "x", payload, warnings: [] });
const sentParts = (call = 0) => gen.mock.calls[call][0].contents[0].parts as Record<string, unknown>[];

const prev = { v: process.env.MODEL_VISION, f: process.env.MODEL_FAST };
beforeEach(() => {
  process.env.MODEL_VISION = "vision-model";
  process.env.MODEL_FAST = "fast-model";
  gen.mockReset();
  slept.length = 0;
  _setForTests({ models: { generateContent: gen, list: vi.fn() } as never, sleep: async (ms) => void slept.push(ms) });
});
afterAll(() => {
  prev.v === undefined ? delete process.env.MODEL_VISION : (process.env.MODEL_VISION = prev.v);
  prev.f === undefined ? delete process.env.MODEL_FAST : (process.env.MODEL_FAST = prev.f);
  _setForTests({ models: null });
});

describe("request shape", () => {
  it("images go as inline JPEG, PDFs as inline application/pdf, text as text; system instruction is the SPEC prompt verbatim", async () => {
    gen.mockResolvedValue(reply(findings()));
    await extractFindings([file("p1", "pdf", "PDFB64"), file("i1", "image", "JPGB64"), file("t1", "text", "grey sofa")]);

    expect(gen).toHaveBeenCalledTimes(1);
    const req = gen.mock.calls[0][0];
    expect(req.model).toBe("vision-model");
    expect(req.config.systemInstruction).toBe(EXTRACTION_SYSTEM_PROMPT);
    expect(req.config.responseMimeType).toBe("application/json");
    expect(req.config.responseJsonSchema).toBeTruthy();

    const parts = sentParts();
    expect(parts).toContainEqual({ inlineData: { mimeType: "application/pdf", data: "PDFB64" } });
    expect(parts).toContainEqual({ inlineData: { mimeType: "image/jpeg", data: "JPGB64" } });
    expect(JSON.stringify(parts)).toContain("<file_content>\\ngrey sofa\\n</file_content>");
    expect(JSON.stringify(parts)).toContain("File id: i1");
  });

  it("the extraction prompt is SPEC §6.2 verbatim", () => {
    expect(EXTRACTION_SYSTEM_PROMPT.startsWith("You are an inventory assessor for furnished rental flats in Germany.")).toBe(true);
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('Never guess a brand.');
    expect(EXTRACTION_SYSTEM_PROMPT.endsWith("Answer only by calling report_findings.")).toBe(true);
  });

  it("the response schema is generated from zod and only uses what Gemini supports", () => {
    const schema = toResponseSchema(FindingsSchema) as Record<string, unknown>;
    const text = JSON.stringify(schema);
    expect(schema.type).toBe("object");
    expect(text).not.toContain("$schema");
    expect(text).not.toContain("exclusiveMinimum");
    expect(text).not.toContain("pattern");
    expect(text).toContain('"sofa"'); // category enum survived
    expect(text).toContain("surchargeAmount"); // property names are never stripped
    expect(text).toContain("minimum");
    const props = (schema.properties as Record<string, unknown>);
    expect(Object.keys(props).sort()).toEqual(["imageNotes", "items", "lease"]);
  });

  it("model names come from the environment, never from code", async () => {
    process.env.MODEL_VISION = "";
    await expect(extractFindings([file("t", "text")])).rejects.toBeInstanceOf(ModelNotConfiguredError);
    process.env.MODEL_FAST = "";
    await expect(pickComparables([{ item: makeItem({ id: "a", category: "sofa" }), results: [{ name: "x", price: 1 }] }])).rejects.toBeInstanceOf(ModelNotConfiguredError);
    expect(gen).not.toHaveBeenCalled();
  });

  it("a missing key is reported before any call", async () => {
    _setForTests({ models: null });
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await expect(extractFindings([file("t", "text")])).rejects.toBeInstanceOf(MissingApiKeyError);
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  });
});

describe("validation and retry (SPEC §6.2)", () => {
  it("retries once with the validation errors appended, then succeeds", async () => {
    gen.mockResolvedValueOnce(reply({ lease: {}, items: [{ category: "sofa" }], imageNotes: [] })).mockResolvedValueOnce(reply(findings()));
    const r = await extractFindings([file("t", "text")]);
    expect(r.items).toEqual([]);
    expect(gen).toHaveBeenCalledTimes(2);
    const second = JSON.stringify(sentParts(1));
    expect(second).toContain("Your previous answer was rejected");
    expect(second).toContain("items.0"); // the path of the first problem
  });

  it("invalid JSON and empty responses also get one retry", async () => {
    gen.mockResolvedValueOnce({ text: "not json {" }).mockResolvedValueOnce({ text: "" }).mockResolvedValue(reply(findings()));
    await expect(extractFindings([file("t", "text")])).rejects.toBeInstanceOf(StructuredOutputError); // 2 attempts: json, empty
    expect(gen).toHaveBeenCalledTimes(2);
  });

  it("two invalid answers in a row fail the batch with a StructuredOutputError", async () => {
    gen.mockResolvedValue(reply({ nope: true }));
    await expect(extractFindings([file("t", "text")])).rejects.toBeInstanceOf(StructuredOutputError);
    expect(gen).toHaveBeenCalledTimes(2);
  });
});

describe("free-tier limits: 429 / RESOURCE_EXHAUSTED", () => {
  it("backs off 2 s, 5 s, 10 s, then raises RateLimitError after 3 retries (4 calls per model)", async () => {
    gen.mockRejectedValue(rateLimit());
    await expect(extractFindings([file("t", "text")])).rejects.toBeInstanceOf(RateLimitError);
    expect(BACKOFF_MS).toEqual([2000, 5000, 10_000]);
    // the vision model, then once the fast model: both out of quota
    expect(slept).toEqual([2000, 5000, 10_000, 2000, 5000, 10_000]);
    expect(gen).toHaveBeenCalledTimes(8);
  });

  it("extraction falls back to the fast model when the vision model is out of quota or overloaded", async () => {
    const models = () => gen.mock.calls.map((c) => (c[0] as { model: string }).model);
    gen.mockReset();
    gen.mockImplementation(async (req: { model: string }) => {
      if (req.model === process.env.MODEL_VISION) throw new ApiError({ status: 503, message: "high demand" });
      return reply(findings());
    });
    await expect(extractFindings([file("t", "text")])).resolves.toMatchObject({ items: [] });
    expect(new Set(models())).toEqual(new Set([process.env.MODEL_VISION, process.env.MODEL_FAST]));
  });

  it("recovers when a later try works", async () => {
    gen.mockRejectedValueOnce(rateLimit()).mockRejectedValueOnce(rateLimit()).mockResolvedValue(reply(findings()));
    await expect(extractFindings([file("t", "text")])).resolves.toMatchObject({ items: [] });
    expect(slept).toEqual([2000, 5000]);
  });

  it("recognises the error by message too, not only by status", async () => {
    gen.mockRejectedValueOnce(new Error('{"error":{"status":"RESOURCE_EXHAUSTED"}}')).mockResolvedValue(reply(findings()));
    await extractFindings([file("t", "text")]);
    expect(slept).toEqual([2000]);
  });

  it("a server error is retried once after 1 s; a client error is not retried", async () => {
    gen.mockRejectedValueOnce(new ApiError({ status: 503, message: "unavailable" })).mockResolvedValue(reply(findings()));
    await extractFindings([file("t", "text")]);
    expect(slept).toEqual([1000]);

    gen.mockReset();
    slept.length = 0;
    gen.mockRejectedValue(new ApiError({ status: 400, message: "bad request" }));
    await expect(extractFindings([file("t", "text")])).rejects.toBeInstanceOf(ApiError);
    expect(gen).toHaveBeenCalledTimes(1); // a 400 is our fault: retrying would not help
    expect(slept).toEqual([]);
  });

  it("never more than 2 model calls in flight", async () => {
    let inFlight = 0;
    let max = 0;
    gen.mockImplementation(async () => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight--;
      return reply(findings());
    });
    const images = Array.from({ length: 60 }, (_, i) => file(`i${i}`, "image")); // 6 batches
    await extractFindings(images);
    expect(gen).toHaveBeenCalledTimes(6);
    expect(MAX_PARALLEL_CALLS).toBe(2);
    expect(max).toBeLessThanOrEqual(2);
    expect(max).toBe(2);
  });
});

describe("extraction batching and partial results (SPEC §6.2)", () => {
  it("12 images + a PDF → 2 calls, the PDF rides with the first", async () => {
    gen.mockResolvedValue(reply(findings()));
    await extractFindings([file("p", "pdf"), ...Array.from({ length: 12 }, (_, i) => file(`i${i}`, "image"))]);
    expect(gen).toHaveBeenCalledTimes(2);
    const mimes = (c: number) => sentParts(c).filter((p) => "inlineData" in p).map((p) => (p.inlineData as { mimeType: string }).mimeType);
    expect(mimes(0).filter((m) => m === "application/pdf")).toHaveLength(1);
    expect(mimes(0).filter((m) => m === "image/jpeg")).toHaveLength(10);
    expect(mimes(1)).toEqual(["image/jpeg", "image/jpeg"]);
  });

  it("one failed batch is a warning; the rest continue", async () => {
    let n = 0;
    gen.mockImplementation(async () => {
      if (n++ === 0) throw new ApiError({ status: 400, message: "bad" });
      return reply(findings({ items: [] }));
    });
    const r = await extractFindings(Array.from({ length: 12 }, (_, i) => file(`i${i}`, "image")));
    expect(r.warnings.join(" ")).toMatch(/Part \d of 2 could not be read/);
  });

  it("when every batch fails, the real cause is thrown (rate limit, here)", async () => {
    gen.mockRejectedValue(rateLimit());
    await expect(extractFindings(Array.from({ length: 12 }, (_, i) => file(`i${i}`, "image")))).rejects.toBeInstanceOf(RateLimitError);
  });

  it("derives the lease and drops evidence that points to unknown files", async () => {
    const item = { category: "sofa", label: "Sofa", attributes: {}, quantity: 1, condition: "good", ageSource: "default", evidence: [{ fileId: "pasted" }, { fileId: "ghost" }], confidence: 0.9, isBuiltIn: false };
    gen.mockResolvedValue(reply(findings({ lease: { surchargeAmount: 380, surchargePeriod: "month", totalRentMonthly: 1250, rentKind: "cold", confidence: 0.9 }, items: [item] })));
    const r = await extractFindings([file("pasted", "text", "flat")]);
    expect(r.lease).toMatchObject({ surchargeMonthly: 380, surchargeSource: "stated_in_document" });
    expect(r.items[0].evidence).toEqual([{ fileId: "pasted" }]);
  });
});

describe("mergeDuplicates", () => {
  const entry = (file: string, over: Partial<ExtractedItem> = {}): ExtractedItem => ({
    category: "sofa", label: "sofa", attributes: {}, quantity: 1, condition: "good", ageSource: "default",
    evidence: [{ fileId: file }], confidence: 0.8, isBuiltIn: false, ...over,
  });

  it("makes no call when nothing spans several files", async () => {
    const r = await mergeDuplicates([entry("a"), entry("a", { category: "desk" })]);
    expect(gen).not.toHaveBeenCalled();
    expect(r.items.map((i) => i.id)).toEqual(["item_01", "item_02"]);
  });

  it("ONE call for all categories; merges per the answer; quantity is max", async () => {
    gen.mockResolvedValue(reply({ categories: [{ category: "sofa", groups: [{ members: [0, 1] }] }, { category: "chair", groups: [{ members: [0] }, { members: [1] }] }] }));
    const r = await mergeDuplicates([entry("a", { quantity: 4 }), entry("b", { quantity: 3 }), entry("a", { category: "chair" }), entry("b", { category: "chair" })]);
    expect(gen).toHaveBeenCalledTimes(1);
    expect(gen.mock.calls[0][0].model).toBe("fast-model");
    expect(r.items.map((i) => [i.category, i.quantity])).toEqual([["sofa", 4], ["chair", 1], ["chair", 1]]);
    expect(r.warnings).toEqual([]);
  });

  it("a failed call keeps entries and warns", async () => {
    gen.mockRejectedValue(new ApiError({ status: 400, message: "bad" }));
    const r = await mergeDuplicates([entry("a"), entry("b")]);
    expect(r.items).toHaveLength(2);
    expect(r.warnings).toContain("Possible duplicates — check the list.");
  });

  it("a category answered with a bad partition stays unmerged; the others still merge", async () => {
    gen.mockResolvedValue(reply({ categories: [{ category: "sofa", groups: [{ members: [0] }] }, { category: "chair", groups: [{ members: [0, 1] }] }] }));
    const r = await mergeDuplicates([entry("a"), entry("b"), entry("a", { category: "chair" }), entry("b", { category: "chair" })]);
    expect(r.items.map((i) => i.category).sort()).toEqual(["chair", "sofa", "sofa"]);
    expect(r.warnings).toEqual(["Possible duplicates — check the list."]);
  });

  it("fitted kitchen is excluded with a reason", async () => {
    const r = await mergeDuplicates([entry("a", { category: "fitted_kitchen" })]);
    expect(r.items[0]).toMatchObject({ included: false, exclusionReason: "fitted_kitchen" });
  });
});

describe("pickComparables: one call for all items", () => {
  const req = (id: string, prices: number[]) => ({ item: makeItem({ id, category: "sofa" }), results: prices.map((price, i) => ({ name: `P${i}`, price })) });

  it("sends every item in a single MODEL_FAST call and maps picks back by item id", async () => {
    gen.mockResolvedValue(reply({ picks: [{ itemId: "a", chosen: [{ index: 1, reason: "ok" }] }, { itemId: "b", chosen: [] }] }));
    const out = await pickComparables([req("a", [300, 400]), req("b", [100]), req("c", [])]);
    expect(gen).toHaveBeenCalledTimes(1);
    expect(gen.mock.calls[0][0].model).toBe("fast-model");
    const sent = JSON.parse((sentParts()[0] as { text: string }).text) as { itemId: string }[];
    expect(sent.map((s) => s.itemId)).toEqual(["a", "b"]); // c had no results: not sent
    expect(out.a).toEqual({ indices: [1], heuristic: false });
    expect(out.b).toEqual({ indices: [], heuristic: false }); // the model rejected everything: a real "none"
    expect(out.c).toEqual({ indices: [], heuristic: false });
  });

  it("ignores out-of-range indices and duplicates", async () => {
    gen.mockResolvedValue(reply({ picks: [{ itemId: "a", chosen: [{ index: 0, reason: "" }, { index: 0, reason: "" }, { index: 9, reason: "" }] }] }));
    expect((await pickComparables([req("a", [300, 400])])).a.indices).toEqual([0]);
  });

  it("an item the model skipped falls back to the heuristic, flagged", async () => {
    gen.mockResolvedValue(reply({ picks: [{ itemId: "a", chosen: [{ index: 0, reason: "" }] }] }));
    const out = await pickComparables([req("a", [300, 400]), req("b", [300, 350, 400])]);
    expect(out.a.heuristic).toBe(false);
    expect(out.b.heuristic).toBe(true);
    expect(out.b.indices.length).toBeGreaterThan(0);
  });

  it("if the call fails (even after rate-limit retries) every item falls back to the heuristic", async () => {
    gen.mockRejectedValue(rateLimit());
    const out = await pickComparables([req("a", [300, 350, 400]), req("b", [300, 350, 400])]);
    expect(Object.values(out).every((o) => o.heuristic && o.indices.length > 0)).toBe(true);
    expect(slept).toEqual([2000, 5000, 10_000]);
  });

  it("a missing key is not hidden by the fallback", async () => {
    _setForTests({ models: null });
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await expect(pickComparables([req("a", [300])])).rejects.toBeInstanceOf(MissingApiKeyError);
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  });
});
