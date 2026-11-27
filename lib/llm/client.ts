import { ApiError, GoogleGenAI, type Part } from "@google/genai";
import Bottleneck from "bottleneck";
import { z } from "zod";
import { getEnv } from "../env";
import type { InputFile, Item } from "../types";
import {
  categoriesNeedingMerge,
  combineLease,
  combineMembers,
  heuristicPick,
  planBatches,
  toItem,
  toLeaseFacts,
  validGroups,
  type PickOutcome,
  type PickRequest,
} from "./helpers";
import { EXTRACTION_SYSTEM_PROMPT, MERGE_SYSTEM, PICK_SYSTEM } from "./prompts";
import {
  FindingsSchema,
  MergeBatchSchema,
  PickBatchSchema,
  type ExtractedItem,
  type Findings,
  type ImageNote,
} from "./schemas";
import type { LeaseFacts } from "../types";

// ─────────────────────────────────────────────────────────────────────────────
// The only module that talks to an LLM provider (Google Gen AI SDK, @google/genai).
// Everything else calls extractFindings, mergeDuplicates and pickComparables. To change
// provider, replace what is in this file; prompts, schemas and helpers stay.
// ─────────────────────────────────────────────────────────────────────────────

// ── errors the rest of the app understands ───────────────────────────────────

export class MissingApiKeyError extends Error {
  constructor() {
    super("GEMINI_API_KEY is not set. Add it to .env.local.");
    this.name = "MissingApiKeyError";
  }
}

export class ModelNotConfiguredError extends Error {
  constructor(which: "MODEL_VISION" | "MODEL_FAST") {
    super(
      `${which} is not set. Run npm run llm:models to pick models for your key.`,
    );
    this.name = "ModelNotConfiguredError";
  }
}

/** The free-tier quota stayed exhausted after every retry. */
export class RateLimitError extends Error {
  constructor() {
    super(
      "The AI service is rate limited (RESOURCE_EXHAUSTED) after 3 retries.",
    );
    this.name = "RateLimitError";
  }
}

export class StructuredOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StructuredOutputError";
  }
}

// ── client, limits, backoff ──────────────────────────────────────────────────

/** Free tier: backoff before retry 1, 2 and 3 on 429 / RESOURCE_EXHAUSTED. */
export const BACKOFF_MS = [2000, 5000, 10_000];
/** A model call that takes longer than this is abandoned (an overloaded model can hang for a minute or more). */
export const CALL_TIMEOUT_MS = 60_000;
/** At most this many model calls in flight at once, across the whole app. */
export const MAX_PARALLEL_CALLS = 2;

const g = globalThis as unknown as { __llmLimiter?: Bottleneck };
const limiter: Bottleneck = (g.__llmLimiter ??= new Bottleneck({
  maxConcurrent: MAX_PARALLEL_CALLS,
}));

type Models = Pick<GoogleGenAI["models"], "generateContent" | "list">;
let models: Models | null = null;
let sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Test hooks: swap the SDK surface and the sleep function. */
export function _setForTests(over: {
  models?: Models | null;
  sleep?: (ms: number) => Promise<void>;
}): void {
  if (over.models !== undefined) models = over.models;
  if (over.sleep) sleep = over.sleep;
}

function getModels(): Models {
  if (models) return models;
  const key = getEnv().GEMINI_API_KEY;
  if (!key) throw new MissingApiKeyError();
  return (models = new GoogleGenAI({ apiKey: key }).models);
}

function modelName(which: "MODEL_VISION" | "MODEL_FAST"): string {
  const name = getEnv()[which];
  if (!name) throw new ModelNotConfiguredError(which);
  return name;
}

function isRateLimit(err: unknown): boolean {
  if (err instanceof ApiError && err.status === 429) return true;
  const text = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|\b429\b/.test(text);
}

function isTransient(err: unknown): boolean {
  if (err instanceof ApiError) return err.status >= 500;
  return !(
    err instanceof MissingApiKeyError || err instanceof ModelNotConfiguredError
  );
}

/** The model can't serve the call: overloaded (5xx), out of quota, or our own timeout. */
function isOverloaded(err: unknown): boolean {
  if (err instanceof RateLimitError) return true; // out of quota on this model: another model has its own
  if (err instanceof ApiError) return err.status >= 500;
  const name = err instanceof Error ? err.name : "";
  return name === "TimeoutError" || name === "AbortError";
}

/** One model call with free-tier backoff on 429 and a single retry on transient errors. */
async function callWithBackoff(
  call: () => Promise<string | undefined>,
): Promise<string | undefined> {
  let rateRetries = 0;
  let transientRetried = false;
  for (;;) {
    try {
      return await limiter.schedule(call);
    } catch (err) {
      if (
        err instanceof MissingApiKeyError ||
        err instanceof ModelNotConfiguredError
      )
        throw err;
      if (isRateLimit(err)) {
        if (rateRetries >= BACKOFF_MS.length) throw new RateLimitError();
        await sleep(BACKOFF_MS[rateRetries++]);
        continue;
      }
      if (isTransient(err) && !transientRetried) {
        transientRetried = true;
        await sleep(1000);
        continue;
      }
      throw err;
    }
  }
}

// ── structured output ────────────────────────────────────────────────────────

// Gemini's responseJsonSchema understands only a subset of JSON Schema (see the SDK docs).
const SUPPORTED_KEYS = new Set([
  "$id",
  "$defs",
  "$ref",
  "$anchor",
  "type",
  "format",
  "title",
  "description",
  "enum",
  "items",
  "prefixItems",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "anyOf",
  "oneOf",
  "properties",
  "additionalProperties",
  "required",
  "propertyOrdering",
]);

function sanitize(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitize);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k === "properties" && v && typeof v === "object") {
      // property NAMES are free-form; only sanitize their schemas
      out[k] = Object.fromEntries(
        Object.entries(v).map(([name, sub]) => [name, sanitize(sub)]),
      );
    } else if (SUPPORTED_KEYS.has(k)) {
      out[k] = sanitize(v);
    }
  }
  return out;
}

/** zod schema → JSON schema for responseJsonSchema. */
export function toResponseSchema(schema: z.ZodType): unknown {
  return sanitize(z.toJSONSchema(schema, { io: "output" }));
}

async function generateStructured<S extends z.ZodType>(opts: {
  model: string;
  system: string;
  parts: Part[];
  schema: S;
  maxOutputTokens: number;
  /** Tried once when `model` is overloaded (HTTP 5xx / timeout) even after the normal retry. */
  fallbackModel?: string;
}): Promise<z.output<S>> {
  const m = getModels();
  let model = opts.model;
  const responseJsonSchema = toResponseSchema(opts.schema);

  let lastErrors = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    // One retry with the validation errors appended (SPEC §6.2).
    const parts: Part[] =
      attempt === 0
        ? opts.parts
        : [
            ...opts.parts,
            {
              text: `Your previous answer was rejected:\n${lastErrors}\nAnswer again with corrected JSON.`,
            },
          ];

    let text: string | undefined;
    try {
      text = await callWithBackoff(async () => {
        const res = await m.generateContent({
          model,
          contents: [{ role: "user", parts }],
          config: {
            systemInstruction: opts.system,
            responseMimeType: "application/json",
            responseJsonSchema,
            maxOutputTokens: opts.maxOutputTokens,
            abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
          },
        });
        return res.text;
      });
    } catch (err) {
      if (
        opts.fallbackModel &&
        model !== opts.fallbackModel &&
        isOverloaded(err)
      ) {
        model = opts.fallbackModel; // same prompt and schema, a model with spare capacity
        attempt--;
        continue;
      }
      throw err;
    }

    if (!text) {
      lastErrors = "The response was empty.";
      continue;
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      lastErrors = "The response was not valid JSON.";
      continue;
    }
    const parsed = opts.schema.safeParse(json);
    if (parsed.success) return parsed.data;
    lastErrors = parsed.error.issues
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
  }
  throw new StructuredOutputError(
    `Invalid structured output after retry:\n${lastErrors}`,
  );
}

// ── 1. extraction (MODEL_VISION) ─────────────────────────────────────────────

function fileParts(f: InputFile): Part[] {
  const header: Part = {
    text: `File id: ${f.id} (${f.kind}, "${f.originalName}")`,
  };
  switch (f.kind) {
    case "image":
      return [
        header,
        { inlineData: { mimeType: "image/jpeg", data: f.payload } },
      ];
    case "pdf":
      return [
        header,
        { inlineData: { mimeType: "application/pdf", data: f.payload } },
      ];
    case "docx":
    case "text":
      // Delimited so the model sees it as data
      return [
        header,
        { text: `<file_content>\n${f.payload}\n</file_content>` },
      ];
  }
}

export type ExtractionResult = {
  lease: LeaseFacts;
  items: ExtractedItem[];
  imageNotes: ImageNote[];
  warnings: string[];
};

/**
 * Photos, documents and text → lease facts and furnishing items. Batches of ≤ 10 images per call
 * (SPEC §6.2); a failed batch becomes a warning and the others continue. If every batch fails,
 * the real cause is thrown (missing key, rate limit, …).
 */
export async function extractFindings(
  files: InputFile[],
): Promise<ExtractionResult> {
  const model = modelName("MODEL_VISION");
  const batches = planBatches(files);
  const known = new Set(files.map((f) => f.id));
  const warnings: string[] = [];

  const settled = await Promise.allSettled(
    batches.map((batch) =>
      generateStructured({
        model,
        system: EXTRACTION_SYSTEM_PROMPT,
        parts: batch.flatMap(fileParts),
        schema: FindingsSchema,
        maxOutputTokens: 16_384,
        fallbackModel: getEnv().MODEL_FAST || undefined,
      }),
    ),
  );

  const ok: Findings[] = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") ok.push(s.value);
    else
      warnings.push(
        `Part ${i + 1} of ${batches.length} could not be read. Continuing with the rest.`,
      );
  });

  if (ok.length === 0) {
    const first = settled.find(
      (s): s is PromiseRejectedResult => s.status === "rejected",
    );
    if (first) throw first.reason;
  }

  const items = ok
    .flatMap((f) => f.items)
    // keep only evidence that points to a real file
    .map((it) => ({
      ...it,
      evidence: it.evidence.filter((e) => known.has(e.fileId)),
    }));

  const { lease, warnings: leaseWarnings } = toLeaseFacts(
    combineLease(ok.map((f) => f.lease)),
  );
  warnings.push(...leaseWarnings);
  return {
    lease,
    items,
    imageNotes: ok.flatMap((f) => f.imageNotes),
    warnings,
  };
}

// ── 2. merge duplicates (MODEL_FAST) ─────────────────────────────────────────

/**
 * The same sofa often appears in several photos (SPEC §6.3). All categories that need a decision
 * go to the model in ONE call. If it fails or answers badly, those entries stay unmerged with a hint.
 */
export async function mergeDuplicates(
  items: ExtractedItem[],
): Promise<{ items: Item[]; warnings: string[] }> {
  const warnings: string[] = [];
  const candidates = categoriesNeedingMerge(items);
  const merged: { first: number; item: ExtractedItem }[] = [];
  const decided = new Set<number>();

  if (candidates.size > 0) {
    try {
      const payload = [...candidates].map(([category, idxs]) => ({
        category,
        entries: idxs.map((i, k) => ({
          index: k,
          label: items[i].label,
          attributes: items[i].attributes,
          quantity: items[i].quantity,
          files: items[i].evidence.map((e) => e.fileId),
        })),
      }));
      const res = await generateStructured({
        model: modelName("MODEL_FAST"),
        system: MERGE_SYSTEM,
        parts: [{ text: JSON.stringify(payload) }],
        schema: MergeBatchSchema,
        maxOutputTokens: 4096,
      });

      for (const [category, idxs] of candidates) {
        const answer = res.categories.find((c) => c.category === category);
        if (!answer || !validGroups(answer.groups, idxs.length)) {
          warnings.push("Possible duplicates — check the list.");
          continue;
        }
        idxs.forEach((i) => decided.add(i));
        for (const grp of answer.groups) {
          merged.push({
            first: idxs[Math.min(...grp.members)],
            item: combineMembers(grp.members.map((k) => items[idxs[k]])),
          });
        }
      }
    } catch (err) {
      if (
        err instanceof MissingApiKeyError ||
        err instanceof ModelNotConfiguredError
      )
        throw err;
      warnings.push("Possible duplicates — check the list.");
    }
  }

  items.forEach((it, i) => {
    if (!decided.has(i)) merged.push({ first: i, item: it });
  });
  merged.sort((a, b) => a.first - b.first);
  return {
    items: merged.map((m, k) =>
      toItem(m.item, `item_${String(k + 1).padStart(2, "0")}`),
    ),
    warnings: [...new Set(warnings)],
  };
}

// ── 3. pick comparables (MODEL_FAST) ─────────────────────────────────────────

/**
 * Comparable products for ALL items in one call (SPEC §6.6 step 3). Any item the model skips or
 * answers badly for, and every item if the call fails, falls back to the price heuristic and is
 * flagged so the UI can say it was chosen without an AI check.
 */
export async function pickComparables(
  requests: PickRequest[],
): Promise<Record<string, PickOutcome>> {
  const out: Record<string, PickOutcome> = {};
  const withResults = requests.filter((r) => r.results.length > 0);
  for (const r of requests)
    if (r.results.length === 0)
      out[r.item.id] = { indices: [], heuristic: false };
  if (withResults.length === 0) return out;

  const fallback = (r: PickRequest): PickOutcome => ({
    indices: heuristicPick(r.item, r.results),
    heuristic: true,
  });

  try {
    const res = await generateStructured({
      model: modelName("MODEL_FAST"),
      system: PICK_SYSTEM,
      parts: [
        {
          text: JSON.stringify(
            withResults.map((r) => ({
              itemId: r.item.id,
              item: {
                category: r.item.category,
                label: r.item.label,
                attributes: r.item.attributes,
              },
              results: r.results.map((x, index) => ({
                index,
                name: x.name,
                variant: x.variant,
                price: x.price,
              })),
            })),
          ),
        },
      ],
      schema: PickBatchSchema,
      maxOutputTokens: 8192,
    });
    for (const r of withResults) {
      const answer = res.picks.find((p) => p.itemId === r.item.id);
      if (!answer) {
        out[r.item.id] = fallback(r);
        continue;
      }
      const indices = [...new Set(answer.chosen.map((c) => c.index))].filter(
        (i) => i < r.results.length,
      );
      out[r.item.id] = { indices, heuristic: false };
    }
  } catch (err) {
    // A missing key or model is a setup problem worth surfacing; everything else degrades gracefully.
    if (
      err instanceof MissingApiKeyError ||
      err instanceof ModelNotConfiguredError
    )
      throw err;
    for (const r of withResults) out[r.item.id] = fallback(r);
  }
  return out;
}

export type { PickOutcome, PickRequest } from "./helpers";
