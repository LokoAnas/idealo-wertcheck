import { describe, expect, it } from "vitest";
import { parseModel, rank } from "./llm-models";

const m = (name: string, actions = ["generateContent"]) => ({ name: `models/${name}`, supportedActions: actions });

describe("model selection", () => {
  const raw = [
    "gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3-pro-preview", "gemini-3-flash-preview",
    "gemini-2.0-flash", "gemini-2.5-flash-image", "gemini-2.5-flash-preview-tts", "gemini-flash-latest",
    "gemini-2.5-flash-native-audio-preview", "gemini-embedding-001", "gemma-3-27b-it", "gemini-2.0-flash-live-001",
  ];
  const cands = raw.map((n) => parseModel(m(n))).filter((c) => c !== undefined);

  it("keeps only text+vision Gemini models; drops image, tts, audio, live, embedding, aliases and other families", () => {
    expect(cands.map((c) => c!.name).sort()).toEqual([
      "gemini-2.0-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro", "gemini-3-flash-preview", "gemini-3-pro-preview",
    ]);
  });

  it("models that can't generateContent are ignored", () => {
    expect(parseModel(m("gemini-2.5-pro", ["embedContent"]))).toBeUndefined();
  });

  it("vision: pro tier first; stable before preview, then newest", () => {
    const order = rank(cands as never, ["pro", "flash"]).map((c) => c.name);
    expect(order[0]).toBe("gemini-2.5-pro");
    expect(order[1]).toBe("gemini-3-pro-preview");
    expect(order.indexOf("gemini-2.5-flash")).toBeLessThan(order.indexOf("gemini-2.0-flash"));
  });

  it("fast: flash-lite first, then flash", () => {
    const order = rank(cands as never, ["flash-lite", "flash"]).map((c) => c.name);
    expect(order[0]).toBe("gemini-2.5-flash-lite");
    expect(order.slice(1)).toEqual(["gemini-2.5-flash", "gemini-2.0-flash", "gemini-3-flash-preview"]);
  });
});
