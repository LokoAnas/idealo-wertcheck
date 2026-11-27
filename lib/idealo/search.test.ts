import { beforeEach, describe, expect, it, vi } from "vitest";

const call = vi.fn();
vi.mock("./client", async (orig) => ({ ...(await orig<typeof import("./client")>()), callIdealoTool: (...a: unknown[]) => call(...a) }));
vi.mock("./cache", async (orig) => ({ ...(await orig<typeof import("./cache")>()), cacheGet: () => undefined, cacheSet: () => {} }));
vi.mock("./fixtures", () => ({ readFixture: () => undefined, readNearestFixture: () => undefined, writeFixture: () => {} }));
vi.mock("./usage", () => ({ getUsage: () => ({ exhausted: false, warn: false, used: 0, budget: 500, fraction: 0 }), incrementUsage: () => ({}) }));

import { IdealoAuthError, IdealoDeniedError } from "./client";
import { _expireBreaker, _resetBreaker, searchProducts } from "./search";

const ok = { structuredContent: { results: [{ name: "Sofa", price: "399,00 €", productRef: "r" }] } };
const prevMode = process.env.IDEALO_MODE;

beforeEach(() => {
  call.mockReset();
  _resetBreaker();
  process.env.IDEALO_MODE = "live";
});

describe("search degradation and circuit breaker", () => {
  it("a denied account is reported as 'denied', not 'unreachable', and trips the breaker", async () => {
    call.mockRejectedValue(new IdealoDeniedError());
    const first = await searchProducts("Sofa", { category: "sofa" });
    expect(first).toMatchObject({ results: [], degradedReason: "denied" });

    // later searches don't touch idealo at all
    const second = await searchProducts("Bettgestell", { category: "bed_frame" });
    const third = await searchProducts("Stuhl", { category: "chair" });
    expect(second.degradedReason).toBe("denied");
    expect(third.degradedReason).toBe("denied");
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("an expired login also trips it; a flaky network trips it briefly as 'unreachable'", async () => {
    call.mockRejectedValue(new IdealoAuthError());
    expect((await searchProducts("a", { category: "sofa" })).degradedReason).toBe("auth");
    _resetBreaker();
    call.mockRejectedValue(new Error("fetch failed"));
    expect((await searchProducts("b", { category: "sofa" })).degradedReason).toBe("unreachable");
    expect(call).toHaveBeenCalledTimes(2);
    await searchProducts("c", { category: "sofa" });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("the breaker expires", async () => {
    call.mockRejectedValueOnce(new Error("fetch failed")).mockResolvedValue(ok);
    await searchProducts("a", { category: "sofa" });
    expect((await searchProducts("b", { category: "sofa" })).degradedReason).toBe("unreachable"); // still tripped
    _expireBreaker(); // the cooldown has passed
    const r = await searchProducts("c", { category: "sofa" });
    expect(r).toMatchObject({ source: "live" });
    expect(r.results[0].price).toBe(399);
  });

  it("success does not trip anything", async () => {
    call.mockResolvedValue(ok);
    await searchProducts("a", { category: "sofa" });
    await searchProducts("b", { category: "sofa" });
    expect(call).toHaveBeenCalledTimes(2);
  });
});

afterAllRestore();
function afterAllRestore() {
  // vitest runs this file in its own worker; still leave the env as we found it
  process.on("exit", () => {
    if (prevMode === undefined) delete process.env.IDEALO_MODE;
    else process.env.IDEALO_MODE = prevMode;
  });
}
