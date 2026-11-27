import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/cors";
import { jsonError } from "@/lib/api";
import { findStagingHints, findTemporaryUseHints } from "@/lib/listing/hints";
import { ListingPayloadSchema, type ListingMeta } from "@/lib/listing/schema";
import { FileRejectError, normalizeFile } from "@/lib/files/normalize";
import { errType, log } from "@/lib/log";
import { createSession, getSession, saveSession } from "@/lib/session/store";
import type { InputFile } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// EXTENSION_SPEC §5.1. The browser extension sends the listing the user is looking at; this creates a
// session (kept 7 days, so the tenant can come back) and returns its id. Extraction starts when the
// panel loads. Answers requests from the extension's origin only (§5.2).

const withCors = (res: NextResponse, origin: string | null) => {
  for (const [k, v] of Object.entries(corsHeaders(origin))) res.headers.set(k, v);
  return res;
};

export function OPTIONS(req: Request) {
  return withCors(new NextResponse(null, { status: 204 }), req.headers.get("origin"));
}

/** Does this session still exist? Used by the extension to offer "Reopen". */
export function GET(req: Request) {
  const origin = req.headers.get("origin");
  const id = new URL(req.url).searchParams.get("session");
  const s = id ? getSession(id) : undefined;
  if (!s?.listing) return withCors(NextResponse.json({ exists: false }), origin);
  return withCors(NextResponse.json({ exists: true, createdAt: s.createdAt, title: s.listing.title, url: s.listing.url }), origin);
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const fail = (status: number, code: string, message: string) => withCors(jsonError(status, code, message), origin);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail(400, "bad_request", "The request body must be JSON.");
  }
  const parsed = ListingPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return fail(400, "bad_request", `${i?.message ?? "Invalid listing"}${i?.path.length ? ` (${i.path.join(".")})` : ""}`);
  }
  const p = parsed.data;

  const started = Date.now();
  const session = createSession(Date.now(), { persistent: true });

  // The page text goes in as pasted text. It is data, never instructions (the extraction prompt says so).
  const files: InputFile[] = [
    {
      id: "listing",
      kind: "text",
      originalName: "Listing text",
      mimeType: "text/plain",
      payload: `${p.title}\n\n${p.pageText}`.trim().slice(0, 50_000),
      warnings: [],
    },
  ];

  // Photos run through the same normalization as uploads: EXIF/GPS stripped, resized, JPEG.
  const photoErrors: string[] = [];
  for (const [i, img] of p.images.entries()) {
    try {
      files.push(await normalizeFile(`photo-${i + 1}.jpg`, img.mimeType, Buffer.from(img.base64, "base64")));
    } catch (err) {
      photoErrors.push(err instanceof FileRejectError ? err.message : "A photo couldn't be processed.");
      if (!(err instanceof FileRejectError)) log("listing_photo_error", { type: errType(err) });
    }
  }
  session.files = files;

  const meta: ListingMeta = {
    url: p.url,
    title: p.title,
    source: p.source,
    // the extension scans the page; the server scans again so the rules can't drift or be skipped
    stagingHints: [...new Set([...p.stagingHints, ...findStagingHints(p.pageText)])],
    temporaryUseHints: [...new Set([...p.temporaryUseHints, ...findTemporaryUseHints(p.pageText)])],
    extractedAt: p.extractedAt,
  };
  session.listing = meta;
  saveSession(session);

  log("listing", { photos: files.length - 1, photoErrors: photoErrors.length, chars: p.pageText.length, ms: Date.now() - started });
  return withCors(NextResponse.json({ sessionId: session.id, photos: files.length - 1, photoErrors }), origin);
}
