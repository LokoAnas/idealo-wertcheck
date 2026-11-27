import { NextResponse } from "next/server";
import { z } from "zod";
import { aiErrorResponse, jsonError, readJson } from "@/lib/api";
import { extractDraft, pastedTextFile, type ReviewDraft } from "@/lib/analyze";
import { BLOCKED_MESSAGE, fetchListing } from "@/lib/files/fetchListing";
import { MAX_TEXT_CHARS } from "@/lib/files/normalize";
import { errType, log } from "@/lib/log";
import { createSession, getSession, saveSession } from "@/lib/session/store";
import type { InputFile } from "@/lib/types";
import type { InputFileMeta } from "../upload/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

// SPEC §8: runs §6.2–6.3 (extract, merge) on the session's files plus pasted text / listing URL.

const BodySchema = z.object({
  sessionId: z.string().min(1).optional(),
  pastedText: z.string().max(MAX_TEXT_CHARS, `Pasted text is limited to ${MAX_TEXT_CHARS.toLocaleString("en")} characters.`).optional(),
  url: z.string().max(2048).optional(),
});

export type ExtractResponse = ReviewDraft & { sessionId: string; files: InputFileMeta[] };

export async function POST(req: Request) {
  const parsed = await readJson(req, BodySchema);
  if (!parsed.ok) return parsed.res;
  const { sessionId, pastedText, url } = parsed.data;

  const session = sessionId ? getSession(sessionId) : undefined;
  const text = pastedText?.trim();
  if (sessionId && !session && !text && !url) {
    return jsonError(410, "session_expired", "Your session expired. Upload your files again.");
  }

  const files: InputFile[] = [...(session?.files ?? [])];
  const warnings: string[] = [];

  if (text) files.push(pastedTextFile(text));

  if (url?.trim()) {
    const listing = await fetchListing(url.trim());
    if (listing.ok) {
      files.push({
        id: "listing",
        kind: "text",
        originalName: `Listing from ${listing.host}`,
        mimeType: "text/plain",
        payload: listing.text,
        warnings: [],
      });
    } else {
      warnings.push(listing.message || BLOCKED_MESSAGE);
    }
  }

  if (files.length === 0) {
    return jsonError(400, "no_input", warnings[0] ?? "Add photos, your lease, or type what's in the flat.");
  }

  const started = Date.now();
  try {
    const listingFile = files.find((f) => f.id === "listing");
    const draft = await extractDraft(files, session?.listing ? { listing: { meta: session.listing, text: listingFile?.payload ?? "" } } : {});
    if (session && draft.context) {
      session.context = draft.context; // /api/price turns this into notices
      saveSession(session);
    }
    log("extract", {
      files: files.length,
      items: draft.items.length,
      warnings: draft.warnings.length + warnings.length,
      ms: Date.now() - started,
    });
    const body: ExtractResponse = {
      ...draft,
      warnings: [...warnings, ...draft.warnings],
      sessionId: (session ?? createSession()).id,
      files: files.map(({ payload: _p, ...m }) => m),
    };
    return NextResponse.json(body);
  } catch (err) {
    const status = (err as { status?: unknown })?.status;
    // status and the provider's own message only: never the listing text or photos
    log("extract_failed", { type: errType(err), status: typeof status === "number" ? status : undefined, detail: err instanceof Error ? err.message.slice(0, 200) : undefined, ms: Date.now() - started });
    return aiErrorResponse(err);
  }
}
