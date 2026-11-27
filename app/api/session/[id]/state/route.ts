import { NextResponse } from "next/server";
import { jsonError, readJson } from "@/lib/api";
import { SessionStateSchema } from "@/lib/session/schema";
import { getSession, setSessionState } from "@/lib/session/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The saved part of the flow (surcharge, edited items, prices, answers) for a session. The website and
// the extension panel both load and save it, so they always show the same thing (EXTENSION_SPEC §4.6).
// Same-origin only: no CORS. Letter fields (names, addresses, signature) are never part of it.

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const s = getSession(id);
  if (!s) return jsonError(404, "session_expired", "This session has expired. Check the listing again.");
  return NextResponse.json({
    state: s.state ?? null,
    updatedAt: s.stateUpdatedAt ?? null,
    listing: s.listing ? { title: s.listing.title, url: s.listing.url, source: s.listing.source, extractedAt: s.listing.extractedAt } : null,
    context: s.context ?? null,
    files: s.files.map(({ payload: _p, ...meta }) => meta),
    persistent: Boolean(s.persistent),
    createdAt: s.createdAt,
  });
}

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const parsed = await readJson(req, SessionStateSchema);
  if (!parsed.ok) return parsed.res;
  const s = setSessionState(id, parsed.data);
  if (!s) return jsonError(404, "session_expired", "This session has expired. Check the listing again.");
  return NextResponse.json({ ok: true, updatedAt: s.stateUpdatedAt });
}
