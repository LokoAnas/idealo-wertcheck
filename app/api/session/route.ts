import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { log } from "@/lib/log";
import { deleteSession } from "@/lib/session/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// "Delete my data" (SPEC §9): clears the session immediately. DELETE /api/session?sessionId=…
export async function DELETE(req: Request) {
  const sessionId = new URL(req.url).searchParams.get("sessionId");
  if (!sessionId) return jsonError(400, "bad_request", "sessionId is required.");
  const deleted = deleteSession(sessionId);
  log("session_deleted", { found: deleted });
  return NextResponse.json({ deleted });
}
