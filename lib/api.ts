import { NextResponse } from "next/server";
import type { z } from "zod";
import { MissingApiKeyError, ModelNotConfiguredError, RateLimitError, StructuredOutputError } from "./llm/client";

// Small helpers shared by the API routes. Messages are plain words with a fix (DESIGN_BRIEF §4).

export type ApiErrorBody = { error: { code: string; message: string } };

export function jsonError(status: number, code: string, message: string): NextResponse<ApiErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function readJson<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<{ ok: true; data: z.output<S> } | { ok: false; res: NextResponse<ApiErrorBody> }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, res: jsonError(400, "bad_request", "The request body must be JSON.") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first?.path.length ? ` (${first.path.join(".")})` : "";
    return { ok: false, res: jsonError(400, "bad_request", `${first?.message ?? "Invalid request"}${where}`) };
  }
  return { ok: true, data: parsed.data };
}

/** Map AI-layer failures to a status, code and message the UI can show as-is. */
export function aiErrorResponse(err: unknown): NextResponse<ApiErrorBody> {
  if (err instanceof MissingApiKeyError) {
    return jsonError(503, "missing_api_key", "The AI key is missing. Add GEMINI_API_KEY to .env.local and restart.");
  }
  if (err instanceof ModelNotConfiguredError) {
    return jsonError(503, "model_not_configured", "No AI models are set. Run npm run llm:models, then restart.");
  }
  if (err instanceof RateLimitError) {
    return jsonError(429, "rate_limited", "The AI service is busy (free-tier limit). Wait a minute, then try again.");
  }
  if (err instanceof StructuredOutputError) {
    return jsonError(502, "extraction_failed", "We couldn't read the files reliably. Try again, or type what's in the flat.");
  }
  return jsonError(502, "ai_unavailable", "The AI service didn't respond. Try again in a moment.");
}
