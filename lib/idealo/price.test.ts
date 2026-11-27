import { describe, expect, it } from "vitest";
import { priceAll, type PriceDeps } from "./price";
import { heuristicPick } from "../llm/helpers";
import { makeItem } from "../calc/testHelpers";
import type { PickOutcome, PickRequest } from "../llm/helpers";
import type { SearchResult } from "./types";

const sofa = makeItem({ id: "s", category: "sofa", attributes: { size: "3-seater", color: "grey" } });
const hits = (...prices: number[]): SearchResult[] => prices.map((price, i) => ({ name: `Sofa ${i}`, price, url: `https://example.test/${i}` }));

type Deps = PriceDeps & { searched: string[]; pickCalls: PickRequest[][] };

/** Search answers by query; the picker takes the first 3 results unless told otherwise. */
function deps(byQuery: Record<string, SearchResult[]> = {}, over: Partial<PriceDeps> = {}): Deps {
  const searched: string[] = [];
  const pickCalls: PickRequest[][] = [];
  return {
    searched,
    pickCalls,
    search: async (q) => (searched.push(q), { results: byQuery[q] ?? [], source: "live" }),
    pickAll: async (reqs) => {
      pickCalls.push(reqs);
      return Object.fromEntries(reqs.map((r): [string, PickOutcome] => [r.item.id, { indices: r.results.slice(0, 3).map((_, i) => i), heuristic: false }]));
    },
    now: () => new Date("2026-11-27T12:00:00Z"),
    paceMs: 0,
    ...over,
  };
}

const one = async (item = sofa, d: PriceDeps = deps()) => (await priceAll([item], () => {}, d)).prices[0];

describe("priceAll", () => {
  it("uses the median of chosen comparables and never keeps a productRef", async () => {
    const p = await one(sofa, deps({ "Sofa 3-Sitzer grau": hits(300, 400, 500) }));
    expect(p.status).toBe("matched");
    expect(p.newPriceEach).toBe(400);
    expect(p.matches).toHaveLength(3);
    expect(p.matches[0].productRefFetchedAt).toBe("2026-11-27T12:00:00.000Z");
    expect(p.matches[0]).not.toHaveProperty("productRef");
  });

  it("ONE comparable-pick call covers all items (free-tier budget)", async () => {
    const d = deps({
      "Sofa 3-Sitzer grau": hits(300, 400),
      Bettgestell: hits(150, 160),
      Waschmaschine: hits(380, 400),
    });
    const items = [sofa, makeItem({ id: "b", category: "bed_frame" }), makeItem({ id: "w", category: "washing_machine" }), makeItem({ id: "k", category: "fitted_kitchen", included: false })];
    const out = await priceAll(items, () => {}, d);
    expect(d.pickCalls).toHaveLength(1);
    expect(d.pickCalls[0].map((r) => r.item.id).sort()).toEqual(["b", "s", "w"]);
    expect(out.prices.map((p) => p.itemId)).toEqual(["s", "b", "w"]);
    expect(out.prices.every((p) => p.status === "matched")).toBe(true);
  });

  it("items with no suitable result retry the broad query in a second batched call, then fall back", async () => {
    const d = deps({ "Sofa 3-Sitzer grau": [], Sofa: hits(350, 450), Bettgestell: [] });
    const bed = makeItem({ id: "b", category: "bed_frame" });
    const out = await priceAll([sofa, bed], () => {}, d);
    expect(d.searched).toEqual(["Sofa 3-Sitzer grau", "Bettgestell", "Sofa"]); // bed has no retry query
    expect(d.pickCalls).toHaveLength(1); // only the sofa ever had results
    const [s, b] = out.prices;
    expect(s).toMatchObject({ status: "matched", queryUsed: "Sofa" });
    expect(b).toMatchObject({ status: "fallback", newPriceEach: 250, matches: [] });
  });

  it("at most two pick calls in a run, even when everything needs the retry", async () => {
    const d = deps({ "Sofa 3-Sitzer grau": hits(12), Sofa: hits(15) }, {
      pickAll: async (reqs) => (d.pickCalls.push(reqs), Object.fromEntries(reqs.map((r) => [r.item.id, { indices: [], heuristic: false }]))),
    });
    const p = await one(sofa, d);
    expect(d.pickCalls).toHaveLength(2);
    expect(p.status).toBe("fallback");
  });

  it("plausibility guard: >3× or <0.25× fallback reference → low_confidence", async () => {
    const hi = await one(sofa, deps({ "Sofa 3-Sitzer grau": hits(1500, 1600) }));
    expect(hi.status).toBe("low_confidence");
    expect(hi.note).toContain("Check this price");
    expect((await one(sofa, deps({ "Sofa 3-Sitzer grau": hits(50, 60) }))).status).toBe("low_confidence");
  });

  it("luxury price > €3,000 asks for confirmation", async () => {
    const p = await one(sofa, deps({ "Sofa 3-Sitzer grau": hits(3500, 3600) }));
    expect(p.status).toBe("low_confidence");
    expect(p.note).toContain("confirm");
  });

  it("a heuristic pick is flagged", async () => {
    const d = deps({ "Sofa 3-Sitzer grau": hits(350, 400, 450) }, {
      pickAll: async (reqs) => Object.fromEntries(reqs.map((r) => [r.item.id, { indices: [0, 1, 2], heuristic: true }])),
    });
    const p = await one(sofa, d);
    expect(p.status).toBe("low_confidence");
    expect(p.note).toContain("without an AI check");
  });

  it("degradation shows in the note and is reported", async () => {
    const reasons: string[] = [];
    const d = deps({}, { search: async () => ({ results: [], source: "none", degradedReason: "auth" }) });
    const out = await priceAll([sofa], (e) => e.type === "degraded" && reasons.push(e.reason), d);
    expect(out.degradedReasons.has("auth")).toBe(true);
    expect(reasons).toEqual(["auth"]);
    expect(out.prices[0].note).toContain("weren't available");
  });

  it("emits started for every item first, then priced as they settle", async () => {
    const events: string[] = [];
    await priceAll([sofa, makeItem({ id: "w", category: "washing_machine" })], (e) => events.push(`${e.type}:${"itemId" in e ? e.itemId : ""}`), deps({ "Sofa 3-Sitzer grau": hits(400), Waschmaschine: hits(400) }));
    expect(events).toEqual(["item_started:s", "item_started:w", "item_priced:s", "item_priced:w"]);
  });

  it("one item failing in search does not break the rest", async () => {
    const d = deps({ Waschmaschine: hits(400) }, {
      search: async (q) => {
        if (q.startsWith("Sofa")) throw new Error("boom");
        return { results: hits(400), source: "live" };
      },
    });
    const out = await priceAll([sofa, makeItem({ id: "w", category: "washing_machine" })], () => {}, d);
    expect(out.prices.find((p) => p.itemId === "s")?.status).toBe("failed");
    expect(out.prices.find((p) => p.itemId === "w")?.status).toBe("matched");
  });

  it("only included items are priced", async () => {
    const d = deps({ "Sofa 3-Sitzer grau": hits(400) });
    const out = await priceAll([sofa, makeItem({ id: "k", category: "fitted_kitchen", included: false })], () => {}, d);
    expect(out.prices.map((p) => p.itemId)).toEqual(["s"]);
  });
});

describe("heuristicPick", () => {
  it("drops implausible prices and picks near the median", () => {
    const idx = heuristicPick(sofa, hits(5, 300, 350, 400, 9000));
    expect(idx).not.toContain(0);
    expect(idx).not.toContain(4);
    expect(idx.length).toBe(3);
  });
});
