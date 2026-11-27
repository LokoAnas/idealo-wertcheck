import type { PriceEvent } from "../events";
import { ApiError, priceRequestInit } from "./api";

/** Split a buffer of SSE text into complete events plus the unfinished remainder. */
export function parseSse(buffer: string): { events: PriceEvent[]; rest: string } {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: PriceEvent[] = [];
  for (const block of blocks) {
    const data = block
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trimStart())
      .join("\n");
    if (!data) continue;
    try {
      events.push(JSON.parse(data) as PriceEvent);
    } catch {
      // ignore a malformed block rather than killing the stream
    }
  }
  return { events, rest };
}

/** POST /api/price and call onEvent for each SSE event as it arrives. */
export async function streamPrice(
  body: unknown,
  onEvent: (e: PriceEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/price", { ...priceRequestInit(body), signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") return;
    throw new ApiError(0, "network", "The app server didn't respond. Check that it is still running, then try again.");
  }
  if (!res.ok || !res.body) {
    let message = "Pricing couldn't start. Try again.";
    try {
      message = ((await res.json()) as { error?: { message?: string } }).error?.message ?? message;
    } catch {
      // keep default
    }
    throw new ApiError(res.status, "price_failed", message);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      const parsed = parseSse(buffer);
      buffer = parsed.rest;
      parsed.events.forEach(onEvent);
    }
    // flush a final block that arrived without the trailing blank line
    parseSse(buffer + "\n\n").events.forEach(onEvent);
  } catch (err) {
    if ((err as Error).name !== "AbortError") throw err;
  }
}
