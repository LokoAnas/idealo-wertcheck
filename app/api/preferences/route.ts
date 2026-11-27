import { NextResponse } from "next/server";
import { jsonError, readJson } from "@/lib/api";
import { PrefsSchema, readPrefs, writePrefs } from "@/lib/prefs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Display preferences (theme). Same-origin for the website and the panel; the extension's own pages
// reach it through their host permission. Nothing personal is stored.
export async function GET() {
  return NextResponse.json(readPrefs());
}

export async function PUT(req: Request) {
  const parsed = await readJson(req, PrefsSchema);
  if (!parsed.ok) return parsed.res;
  return NextResponse.json(writePrefs(parsed.data));
}
