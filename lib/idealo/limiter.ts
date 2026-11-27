import Bottleneck from "bottleneck";

// idealo trial tier: 3 req/s, burst 6 (SPEC §7.4).
const g = globalThis as unknown as { __idealoLimiter?: Bottleneck };

export const idealoLimiter: Bottleneck =
  g.__idealoLimiter ??
  (g.__idealoLimiter = new Bottleneck({
    maxConcurrent: 3,
    minTime: 340,
    reservoir: 6,
    reservoirRefreshAmount: 6,
    reservoirRefreshInterval: 1000,
  }));
