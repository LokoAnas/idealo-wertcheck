import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/llm/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/client")>();
  return { ...actual, extractFindings: vi.fn(), mergeDuplicates: vi.fn(), pickComparables: vi.fn() };
});

import { EXAMPLE_ITEMS } from "@/lib/example";
import { MissingApiKeyError, ModelNotConfiguredError, RateLimitError, extractFindings, mergeDuplicates, pickComparables } from "@/lib/llm/client";
import { toItem, toLeaseFacts } from "@/lib/llm/helpers";
import { _clearSessions } from "@/lib/session/store";
import type { PriceEvent } from "@/lib/events";
import type { AnalysisResult } from "@/lib/types";
import { POST as extractPOST } from "./extract/route";
import { DELETE as sessionDELETE } from "./session/route";
import { DELETE as uploadDELETE, POST as uploadPOST, type UploadResponse } from "./upload/route";
import { POST as pricePOST } from "./price/route";
import { POST as recalcPOST } from "./recalculate/route";
import type { ExtractResponse } from "./extract/route";

const mockExtract = vi.mocked(extractFindings);
const mockMerge = vi.mocked(mergeDuplicates);
const mockPick = vi.mocked(pickComparables);

function happyLLM() {
  mockExtract.mockResolvedValue({
    ...toLeaseFacts({ totalRentMonthly: 1250, rentKind: "cold", surchargeAmount: 380, surchargePeriod: "month", sizeSqm: 40, district: "Neukölln", confidence: 0.9 }),
    items: EXAMPLE_ITEMS,
    imageNotes: [],
    warnings: [],
  } as never);
  mockMerge.mockImplementation(async (items) => ({ items: items.map((it, i) => toItem(it, `item_${String(i + 1).padStart(2, "0")}`)), warnings: [] }));
  mockPick.mockImplementation(async (reqs) => Object.fromEntries(reqs.map((r) => [r.item.id, { indices: r.results.slice(0, 2).map((_, i) => i), heuristic: false }])));
}

const json = (url: string, body: unknown, method = "POST") =>
  new Request(`http://localhost${url}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const form = (files: [string, string, string][], sessionId?: string) => {
  const fd = new FormData();
  for (const [name, type, content] of files) fd.append("files", new File([content], name, { type }));
  if (sessionId) fd.append("sessionId", sessionId);
  return new Request("http://localhost/api/upload", { method: "POST", body: fd });
};

async function sse(res: Response): Promise<PriceEvent[]> {
  const text = await res.text();
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((block) => JSON.parse(block.split("\n").find((l) => l.startsWith("data: "))!.slice(6)) as PriceEvent);
}

const prevMode = process.env.IDEALO_MODE;
beforeAll(() => {
  process.env.IDEALO_MODE = "replay"; // no idealo network in tests
});
afterAll(() => {
  if (prevMode === undefined) delete process.env.IDEALO_MODE;
  else process.env.IDEALO_MODE = prevMode;
});
beforeEach(() => {
  _clearSessions();
  mockExtract.mockReset();
  mockMerge.mockReset();
  mockPick.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("POST /api/upload", () => {
  it("accepts good files, rejects the bad one only, never returns payloads", async () => {
    const res = await uploadPOST(form([["list.txt", "text/plain", "grey sofa"], ["clip.mov", "video/quicktime", "x"]]));
    const body = (await res.json()) as UploadResponse;
    expect(res.status).toBe(200);
    expect(body.files).toHaveLength(1);
    expect(body.files[0]).toMatchObject({ kind: "text", originalName: "list.txt" });
    expect(body.files[0]).not.toHaveProperty("payload");
    expect(body.rejected).toEqual([{ name: "clip.mov", reason: expect.stringMatching(/Videos aren't supported/) }]);
  });

  it("stops at 25 files per session and says why", async () => {
    const many = Array.from({ length: 26 }, (_, i): [string, string, string] => [`f${i}.txt`, "text/plain", `item ${i}`]);
    const body = (await (await uploadPOST(form(many))).json()) as UploadResponse;
    expect(body.files).toHaveLength(25);
    expect(body.rejected).toHaveLength(1);
    expect(body.rejected[0].reason).toMatch(/25 files/);

    const more = (await (await uploadPOST(form([["extra.txt", "text/plain", "x"]], body.sessionId))).json()) as UploadResponse;
    expect(more.files).toHaveLength(25);
    expect(more.rejected[0].reason).toMatch(/25 files/);
  });

  it("400 when no files; DELETE removes one file", async () => {
    expect((await uploadPOST(new Request("http://localhost/api/upload", { method: "POST", body: new FormData() }))).status).toBe(400);
    const up = (await (await uploadPOST(form([["a.txt", "text/plain", "a"], ["b.txt", "text/plain", "b"]]))).json()) as UploadResponse;
    const del = await uploadDELETE(new Request(`http://localhost/api/upload?sessionId=${up.sessionId}&fileId=${up.files[0].id}`, { method: "DELETE" }));
    expect(((await del.json()) as UploadResponse).files).toHaveLength(1);
    expect((await uploadDELETE(new Request(`http://localhost/api/upload?sessionId=${up.sessionId}&fileId=nope`, { method: "DELETE" }))).status).toBe(404);
  });
});

describe("POST /api/extract", () => {
  it("text-only: returns lease, items (fitted kitchen excluded) and a session id", async () => {
    happyLLM();
    const res = await extractPOST(json("/api/extract", { pastedText: "Furnished flat ..." }));
    const body = (await res.json()) as ExtractResponse;
    expect(res.status).toBe(200);
    expect(body.sessionId).toBeTruthy();
    expect(body.lease).toMatchObject({ surchargeMonthly: 380, surchargeSource: "stated_in_document", district: "Neukölln" });
    expect(body.items).toHaveLength(7);
    expect(body.items.find((i) => i.category === "fitted_kitchen")).toMatchObject({ included: false, exclusionReason: "fitted_kitchen" });
    expect(body.files).toEqual([expect.objectContaining({ id: "pasted" })]);
  });

  it("uses files already uploaded to the session", async () => {
    happyLLM();
    const up = (await (await uploadPOST(form([["list.txt", "text/plain", "sofa, bed"]]))).json()) as UploadResponse;
    const body = (await (await extractPOST(json("/api/extract", { sessionId: up.sessionId }))).json()) as ExtractResponse;
    expect(body.sessionId).toBe(up.sessionId);
    const sent = mockExtract.mock.calls[0][0];
    expect(sent.map((f) => f.payload)).toContain("sofa, bed");
  });

  it("400 with the hint when there is no input", async () => {
    const res = await extractPOST(json("/api/extract", {}));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string; message: string } }).error).toMatchObject({
      code: "no_input",
      message: expect.stringContaining("Add photos, your lease"),
    });
  });

  it("410 for an expired session with nothing else to read", async () => {
    expect((await extractPOST(json("/api/extract", { sessionId: "gone" }))).status).toBe(410);
  });

  it("blocked listing URL: message instead of failure when other input exists, 400 when it is the only input", async () => {
    happyLLM();
    const only = await extractPOST(json("/api/extract", { url: "http://127.0.0.1:6274/x" }));
    expect(only.status).toBe(400);
    expect(JSON.stringify(await only.json())).toContain("blocked automatic reading");

    const withText = (await (await extractPOST(json("/api/extract", { url: "http://127.0.0.1/x", pastedText: "flat" }))).json()) as ExtractResponse;
    expect(withText.warnings.join(" ")).toContain("blocked automatic reading");
    expect(withText.items.length).toBeGreaterThan(0);
  });

  it("rejects pasted text over 50,000 characters", async () => {
    expect((await extractPOST(json("/api/extract", { pastedText: "x".repeat(50_001) }))).status).toBe(400);
  });

  it("maps AI failures to clear statuses and messages", async () => {
    const post = () => extractPOST(json("/api/extract", { pastedText: "flat" }));

    mockExtract.mockRejectedValue(new MissingApiKeyError());
    const r1 = await post();
    expect(r1.status).toBe(503);
    expect(JSON.stringify(await r1.json())).toContain("GEMINI_API_KEY");

    mockExtract.mockRejectedValue(new ModelNotConfiguredError("MODEL_VISION"));
    const r2 = await post();
    expect(r2.status).toBe(503);
    expect(((await r2.json()) as { error: { code: string; message: string } }).error).toMatchObject({ code: "model_not_configured", message: expect.stringContaining("llm:models") });

    mockExtract.mockRejectedValue(new RateLimitError());
    const r3 = await post();
    expect(r3.status).toBe(429);
    expect(((await r3.json()) as { error: { code: string; message: string } }).error).toMatchObject({ code: "rate_limited", message: expect.stringContaining("free-tier limit") });

    mockExtract.mockRejectedValue(new Error("network down"));
    const r4 = await post();
    expect(r4.status).toBe(502);
    expect(JSON.stringify(await r4.json())).toContain("Try again");
  });
});

describe("POST /api/price (SSE)", () => {
  async function extractedItems() {
    happyLLM();
    const ex = (await (await extractPOST(json("/api/extract", { pastedText: "flat" }))).json()) as ExtractResponse;
    return ex;
  }

  it("streams started/priced per included item, then done with a full AnalysisResult", async () => {
    const ex = await extractedItems();
    const res = await pricePOST(json("/api/price", { sessionId: ex.sessionId, items: ex.items, lease: ex.lease, eligibility: { inBerlin: "yes" } }));
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const events = await sse(res);
    const types = events.map((e) => e.type);
    expect(types.filter((t) => t === "item_started")).toHaveLength(6); // fitted kitchen not priced
    expect(types.filter((t) => t === "item_priced")).toHaveLength(6);
    expect(types.at(-1)).toBe("done");

    const done = events.at(-1) as Extract<PriceEvent, { type: "done" }>;
    expect(done.result.sessionId).toBe(ex.sessionId);
    expect(done.result.charged).toBe(380);
    expect(done.result.verdict).toBe("far_above");
    expect(done.result.idealoMode).toBe("replay");
    expect(done.result.caveats.length).toBeGreaterThanOrEqual(3);
  });

  it("validates the body: bad quantity, duplicate ids, missing lease", async () => {
    const ex = await extractedItems();
    const bad = { ...ex.items[0], quantity: 0 };
    expect((await pricePOST(json("/api/price", { sessionId: "s", items: [bad], lease: ex.lease }))).status).toBe(400);
    expect((await pricePOST(json("/api/price", { sessionId: "s", items: [ex.items[0], ex.items[0]], lease: ex.lease }))).status).toBe(400);
    expect((await pricePOST(json("/api/price", { sessionId: "s", items: [] }))).status).toBe(400);
  });

  it("no included items still finishes with a €0 guideline maximum", async () => {
    const ex = await extractedItems();
    const none = ex.items.map((i) => ({ ...i, included: false, exclusionReason: "user_removed" as const }));
    const events = await sse(await pricePOST(json("/api/price", { sessionId: "s", items: none, lease: ex.lease })));
    const done = events.at(-1) as Extract<PriceEvent, { type: "done" }>;
    expect(done.result.scenarios.allNew.fairMonthlyMax).toBe(0);
    expect(done.result.verdict).toBe("far_above");
  });
});

describe("POST /api/recalculate", () => {
  it("recomputes after a manual price and age edit; stale computed warnings are replaced", async () => {
    happyLLM();
    const ex = (await (await extractPOST(json("/api/extract", { pastedText: "flat" }))).json()) as ExtractResponse;
    const events = await sse(await pricePOST(json("/api/price", { sessionId: ex.sessionId, items: ex.items, lease: ex.lease })));
    const result = (events.at(-1) as Extract<PriceEvent, { type: "done" }>).result;

    // user types a price of €5,000 for the sofa and an age of 4 years
    const edited: AnalysisResult = {
      ...result,
      warnings: [...result.warnings, "2 items could not be priced and are not counted."],
      prices: result.prices.map((p) => (p.itemId === "item_01" ? { ...p, status: "manual", newPriceEach: 5000, matches: [] } : p)),
      items: result.items.map((i) => (i.id === "item_01" ? { ...i, ageYears: 4, ageSource: "user_entered" as const } : i)),
    };
    const res = await recalcPOST(json("/api/recalculate", edited));
    const out = (await res.json()) as AnalysisResult;

    const others = result.prices.filter((p) => p.itemId !== "item_01").reduce((s, p) => s + (p.newPriceEach ?? 0), 0);
    expect(out.scenarios.allNew.itemsValue).toBeCloseTo(5000 + others, 2);
    // best estimate: sofa at 4 years = 60%
    expect(out.scenarios.bestEstimate.itemsValue).toBeGreaterThan(3000);
    expect(out.prices.find((p) => p.itemId === "item_01")?.status).toBe("manual");
    expect(out.warnings.some((w) => w.includes("could not be priced"))).toBe(false);
  });

  it("changing the surcharge changes the verdict", async () => {
    happyLLM();
    const ex = (await (await extractPOST(json("/api/extract", { pastedText: "flat" }))).json()) as ExtractResponse;
    const result = (await sse(await pricePOST(json("/api/price", { sessionId: ex.sessionId, items: ex.items, lease: ex.lease })))).at(-1) as Extract<PriceEvent, { type: "done" }>;
    const fair = result.result.scenarios.allNew.fairMonthlyMax;
    const out = (await (await recalcPOST(json("/api/recalculate", { ...result.result, lease: { ...result.result.lease, surchargeMonthly: fair - 1, surchargeSource: "user_entered" } }))).json()) as AnalysisResult;
    expect(out.verdict).toBe("within");
    expect(out.overpaymentMonthlyAllNew).toBe(0);
  });

  it("400 on an invalid body", async () => {
    expect((await recalcPOST(json("/api/recalculate", { nope: true }))).status).toBe(400);
  });
});

describe("DELETE /api/session", () => {
  it("clears the session immediately", async () => {
    const up = (await (await uploadPOST(form([["a.txt", "text/plain", "a"]]))).json()) as UploadResponse;
    const del = await sessionDELETE(new Request(`http://localhost/api/session?sessionId=${up.sessionId}`, { method: "DELETE" }));
    expect(await del.json()).toEqual({ deleted: true });
    expect((await extractPOST(json("/api/extract", { sessionId: up.sessionId }))).status).toBe(410);
    expect((await sessionDELETE(new Request("http://localhost/api/session", { method: "DELETE" }))).status).toBe(400);
  });
});
