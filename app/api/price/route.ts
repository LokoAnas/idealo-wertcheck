import { z } from "zod";
import { jsonError, readJson } from "@/lib/api";
import { priceAndCalculate } from "@/lib/analyze";
import type { PriceEvent } from "@/lib/events";
import { listingNotices, withoutDuplicates } from "@/lib/listing/decide";
import { errType, log } from "@/lib/log";
import { getSession } from "@/lib/session/store";
import {
  ELIGIBILITY_KEYS,
  EligibilityAnswerSchema,
  ItemSchema,
  LeaseFactsSchema,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// SPEC §8: stream item_started / item_priced / item_failed / budget_warning / done as SSE.

const EligibilitySchema = z.object(
  Object.fromEntries(ELIGIBILITY_KEYS.map((k) => [k, EligibilityAnswerSchema.optional()])),
);

const BodySchema = z.object({
  sessionId: z.string().min(1),
  items: z.array(ItemSchema).max(200),
  lease: LeaseFactsSchema,
  eligibility: EligibilitySchema.default({}),
});

export async function POST(req: Request) {
  const parsed = await readJson(req, BodySchema);
  if (!parsed.ok) return parsed.res;
  const { sessionId, items, lease, eligibility } = parsed.data;

  if (new Set(items.map((i) => i.id)).size !== items.length) {
    return jsonError(400, "bad_request", "Item ids must be unique.");
  }

  // Listing sessions carry what extraction learned about the listing (staged photos, temporary-use
  // wording). It becomes notices in the result, decided on the server, not trusted from the browser.
  const ctx = getSession(sessionId)?.context;
  const warnings = ctx ? withoutDuplicates(listingNotices(ctx), eligibility) : [];

  const encoder = new TextEncoder();
  const started = Date.now();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: PriceEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
        } catch {
          closed = true; // client went away
        }
      };
      try {
        await priceAndCalculate({ sessionId, lease, items, eligibility, emit, warnings });
        log("price", { items: items.length, ms: Date.now() - started });
      } catch (err) {
        log("price_failed", { type: errType(err), ms: Date.now() - started });
        emit({ type: "error", code: "pricing_failed", message: "Pricing stopped unexpectedly. Try again." });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
