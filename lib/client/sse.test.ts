import { describe, expect, it } from "vitest";
import { parseSse } from "./sse";

describe("parseSse", () => {
  const ev = (type: string, extra = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...extra })}\n\n`;

  it("parses complete events", () => {
    const { events, rest } = parseSse(ev("item_started", { itemId: "a", label: "Sofa" }) + ev("done"));
    expect(events.map((e) => e.type)).toEqual(["item_started", "done"]);
    expect(rest).toBe("");
  });

  it("keeps a partial event for the next chunk", () => {
    const full = ev("item_started", { itemId: "a", label: "Sofa" });
    const a = parseSse(full.slice(0, 30));
    expect(a.events).toEqual([]);
    const b = parseSse(a.rest + full.slice(30));
    expect(b.events).toHaveLength(1);
  });

  it("ignores malformed blocks and comment lines", () => {
    const { events } = parseSse(": keepalive\n\n" + "event: x\ndata: {not json\n\n" + ev("done"));
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });
});
