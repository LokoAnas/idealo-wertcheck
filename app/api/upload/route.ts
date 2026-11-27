import Bottleneck from "bottleneck";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { FileRejectError, normalizeFile } from "@/lib/files/normalize";
import { errType, log } from "@/lib/log";
import { MAX_FILES_PER_SESSION, createSession, getSession, removeFile } from "@/lib/session/store";
import type { InputFile } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// SPEC §8: validate + normalize files, keep payloads server-side, return metadata only.
// One bad file never blocks the others (SPEC §11 #2, #3).

export type InputFileMeta = Omit<InputFile, "payload">;
export type UploadResponse = {
  sessionId: string;
  files: InputFileMeta[]; // every file now in the session
  rejected: { name: string; reason: string }[];
};

const meta = ({ payload: _payload, ...rest }: InputFile): InputFileMeta => rest;

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, "bad_request", "The upload couldn't be read. Try again.");
  }

  const incoming = form.getAll("files").filter((v): v is File => v instanceof File);
  if (incoming.length === 0) return jsonError(400, "no_input", "Choose at least one file.");

  const sid = form.get("sessionId");
  const existing = typeof sid === "string" && sid ? getSession(sid) : undefined;
  const session = existing ?? createSession();

  const started = Date.now();
  const rejected: UploadResponse["rejected"] = [];
  const room = Math.max(0, MAX_FILES_PER_SESSION - session.files.length);
  const accepted = incoming.slice(0, room);
  for (const f of incoming.slice(room)) {
    rejected.push({ name: f.name, reason: `Limit is ${MAX_FILES_PER_SESSION} files per session.` });
  }

  const limiter = new Bottleneck({ maxConcurrent: 4 });
  const results = await Promise.all(
    accepted.map((f) =>
      limiter.schedule(async () => {
        try {
          const buf = Buffer.from(await f.arrayBuffer());
          return { ok: true as const, file: await normalizeFile(f.name, f.type, buf) };
        } catch (err) {
          if (err instanceof FileRejectError) return { ok: false as const, name: f.name, reason: err.message };
          log("upload_file_error", { type: errType(err) });
          return { ok: false as const, name: f.name, reason: "This file couldn't be processed." };
        }
      }),
    ),
  );

  for (const r of results) {
    if (r.ok) session.files.push(r.file);
    else rejected.push({ name: r.name, reason: r.reason });
  }

  log("upload", {
    received: incoming.length,
    accepted: results.filter((r) => r.ok).length,
    rejected: rejected.length,
    ms: Date.now() - started,
  });

  const body: UploadResponse = { sessionId: session.id, files: session.files.map(meta), rejected };
  return NextResponse.json(body);
}

/** Remove one file (FileChip ✕): DELETE /api/upload?sessionId=…&fileId=… */
export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");
  const fileId = url.searchParams.get("fileId");
  if (!sessionId || !fileId) return jsonError(400, "bad_request", "sessionId and fileId are required.");
  if (!removeFile(sessionId, fileId)) return jsonError(404, "not_found", "That file isn't in this session any more.");
  const files = getSession(sessionId)?.files.map(meta) ?? [];
  return NextResponse.json({ sessionId, files });
}
