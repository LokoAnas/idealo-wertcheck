import { getEnv } from "../env";
import { IdealoAuthError, IdealoDeniedError, callIdealoTool } from "./client";
import { adaptSearchResponse, buildSearchArgs, SchemaNotMappedError } from "./adapter";
import { cacheGet, cacheKey, cacheSet } from "./cache";
import { readFixture, readNearestFixture, writeFixture } from "./fixtures";
import { idealoLimiter } from "./limiter";
import type { SearchHint, SearchOutcome } from "./types";
import { getUsage } from "./usage";

// One entry point for product search: modes, cache, budget, rate limit, degradation.
// SPEC §7.4, §7.5, §11 #28–31.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function replayLookup(query: string, hint: SearchHint, degradedReason?: SearchOutcome["degradedReason"]): SearchOutcome {
  const marketplace = getEnv().IDEALO_MARKETPLACE;
  const exact = readFixture(query, marketplace);
  if (exact) return { results: exact.results, source: "fixture", degradedReason };
  const near = readNearestFixture(hint.category, marketplace);
  if (near) return { results: near.results, source: "fixture_nearest", degradedReason };
  return { results: [], source: "none", degradedReason };
}

// Circuit breaker: once live idealo has failed, stop hitting it for a while. Every further search
// goes straight to saved data, so a refused or unreachable idealo costs one failure, not one per item.
type Trip = { until: number; reason: NonNullable<SearchOutcome["degradedReason"]> };
const g = globalThis as unknown as { __idealoTrip?: Trip | null };
const TRIP_MS = { denied: 5 * 60_000, auth: 5 * 60_000, unreachable: 30_000 } as const;

function trip(reason: keyof typeof TRIP_MS): void {
  g.__idealoTrip = { until: Date.now() + TRIP_MS[reason], reason };
}
export function _resetBreaker(): void {
  g.__idealoTrip = null;
}
/** Test hook: act as if the cooldown has passed. */
export function _expireBreaker(): void {
  if (g.__idealoTrip) g.__idealoTrip.until = 0;
}

const isRateLimit = (err: unknown) =>
  /429|rate.?limit|too many/i.test(err instanceof Error ? err.message : String(err));

async function liveSearch(query: string, marketplace: string) {
  const args = buildSearchArgs(query, marketplace);
  const call = () => idealoLimiter.schedule(() => callIdealoTool("search_products", args));
  let raw;
  try {
    raw = await call();
  } catch (err) {
    if (!isRateLimit(err)) throw err;
    await sleep(2000); // §11 #29: back off 2 s, retry once
    raw = await call();
  }
  return adaptSearchResponse(raw);
}

export async function searchProducts(query: string, hint: SearchHint): Promise<SearchOutcome> {
  const env = getEnv();
  if (env.IDEALO_MODE === "replay") return replayLookup(query, hint);

  const key = cacheKey(query, env.IDEALO_MARKETPLACE);
  const cached = cacheGet(key);
  if (cached) return { results: cached, source: "cache" };

  if (getUsage().exhausted) return replayLookup(query, hint, "budget");
  if (g.__idealoTrip && Date.now() < g.__idealoTrip.until) return replayLookup(query, hint, g.__idealoTrip.reason);

  try {
    const results = await liveSearch(query, env.IDEALO_MARKETPLACE);
    if (results.length > 0) cacheSet(key, results);
    if (env.IDEALO_MODE === "record") {
      writeFixture({ query, marketplace: env.IDEALO_MARKETPLACE, category: hint.category, results });
    }
    return { results, source: "live" };
  } catch (err) {
    // Never let idealo problems break the flow: switch to saved data with a visible notice.
    if (err instanceof SchemaNotMappedError) return replayLookup(query, hint, "not_mapped");
    if (err instanceof IdealoDeniedError) {
      trip("denied");
      return replayLookup(query, hint, "denied");
    }
    if (err instanceof IdealoAuthError) {
      trip("auth");
      return replayLookup(query, hint, "auth");
    }
    trip("unreachable");
    return replayLookup(query, hint, "unreachable");
  }
}
