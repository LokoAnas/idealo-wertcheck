import { z } from "zod";
import type { SearchResult } from "./types";

// Mapped from the real schema in docs/idealo-schema-notes.md (probe of 2026-11-27).
//   search_products args:   { query, country, filters?: { availableOnly, minPrice, maxPrice, … } }
//   search_products result: structuredContent.results[] =
//     { productRef, itemType: PRODUCT|CLUSTER|SINGLE_OFFER, name, nameDelta?, price: "613,99 €",
//       url, imageUrl, totalOfferCount, badges? }
// There is no result-limit parameter; the server returns about 10 hits.

export class SchemaNotMappedError extends Error {
  constructor(what: string) {
    super(`idealo adapter: ${what} not mapped`);
    this.name = "SchemaNotMappedError";
  }
}

export function buildSearchArgs(query: string, marketplace: string): Record<string, unknown> {
  return {
    query,
    country: marketplace,
    // current replacement value: ignore products nobody sells right now
    filters: { availableOnly: true },
  };
}

// ── price parsing ────────────────────────────────────────────────────────────

/**
 * Prices arrive as German-formatted strings ("613,99 €", "1.299,00 €", "ab 89,90 €").
 * Be defensive anyway: plain numbers, English formatting, nested objects, cents.
 * Returns EUR, or undefined if no usable positive price.
 */
export function parsePrice(raw: unknown): number | undefined {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : undefined;

  if (typeof raw === "string") {
    const digits = raw.replace(/[^\d.,]/g, "");
    if (!/\d/.test(digits)) return undefined;
    const lastComma = digits.lastIndexOf(",");
    const lastDot = digits.lastIndexOf(".");
    let normalized: string;
    if (lastComma >= 0 && lastDot >= 0) {
      // the later separator is the decimal one
      normalized =
        lastComma > lastDot
          ? digits.replace(/\./g, "").replace(",", ".")
          : digits.replace(/,/g, "");
    } else if (lastComma >= 0) {
      // "12,5" / "12,50" decimal; "1,299" or "1,299,000" thousands
      normalized = /,\d{3}(,|$)/.test(digits) && digits.split(",").length > 2 || /^\d{1,3}(,\d{3})+$/.test(digits)
        ? digits.replace(/,/g, "")
        : digits.replace(",", ".");
    } else if (lastDot >= 0) {
      // "1.299" (thousands) vs "12.50" (decimal)
      normalized = /^\d{1,3}(\.\d{3})+$/.test(digits) ? digits.replace(/\./g, "") : digits;
    } else {
      normalized = digits;
    }
    const n = Number(normalized);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }

  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    for (const k of ["cents", "priceInCents", "amountInCents"]) {
      if (typeof o[k] === "number" && o[k] > 0) return (o[k] as number) / 100;
    }
    for (const k of ["amount", "value", "price", "formatted", "display"]) {
      if (k in o) {
        const n = parsePrice(o[k]);
        if (n !== undefined) return n;
      }
    }
  }
  return undefined;
}

// ── response adapter ─────────────────────────────────────────────────────────

const RawResultSchema = z
  .object({
    productRef: z.string().optional(),
    itemType: z.string().optional(),
    name: z.string().min(1),
    nameDelta: z.string().optional(),
    price: z.unknown().optional(),
    url: z.string().optional(),
  })
  .passthrough();

const ResponseSchema = z.object({ results: z.array(z.unknown()) }).passthrough();

function extractPayload(raw: unknown): unknown {
  const r = raw as { structuredContent?: unknown; content?: { type: string; text?: string }[] };
  if (r?.structuredContent) return r.structuredContent;
  for (const b of r?.content ?? []) {
    if (b.type === "text" && b.text) {
      try {
        return JSON.parse(b.text);
      } catch {
        // not JSON: ignore
      }
    }
  }
  return raw;
}

/** Raw tool result → SearchResult[]. Skips hits without a name or a usable price. */
export function adaptSearchResponse(raw: unknown): SearchResult[] {
  const r = raw as { isError?: boolean; content?: { type: string; text?: string }[] };
  if (r?.isError) {
    const msg = r.content?.find((b) => b.type === "text")?.text ?? "tool error";
    throw new Error(`idealo search_products error: ${msg.slice(0, 200)}`);
  }

  const parsed = ResponseSchema.safeParse(extractPayload(raw));
  if (!parsed.success) throw new Error("idealo search_products: unexpected response shape");

  const out: SearchResult[] = [];
  for (const item of parsed.data.results) {
    const hit = RawResultSchema.safeParse(item);
    if (!hit.success) continue;
    const price = parsePrice(hit.data.price);
    if (price === undefined) continue;
    out.push({
      name: hit.data.name,
      variant: hit.data.nameDelta,
      price,
      url: hit.data.url,
      productRef: hit.data.productRef,
    });
  }
  return out;
}
