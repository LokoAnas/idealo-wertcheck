import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

// SPIKE ONLY (EXTENSION_SPEC §9 step 0). Not part of the product: it records what the spike
// extension observes so the findings can be read back, and proves a POST from the extension's
// service worker reaches localhost:3000. Replaced by POST /api/listing in step 1.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILE = path.join(process.cwd(), ".cache", "spike-log.json");
const CORS = {
  "Access-Control-Allow-Origin": "*", // spike only; the real route allows the extension origin only
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
};

type Entry = { at: string; origin: string | null; kind: string; [k: string]: unknown };

const read = (): Entry[] => {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8")) as Entry[];
  } catch {
    return [];
  }
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  const url = new URL(req.url);
  if (url.searchParams.get("clear")) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, "[]");
  }
  return NextResponse.json(read(), { headers: CORS });
}

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "not json" }, { status: 400, headers: CORS });
  }

  // never keep image bytes in the log: only their size and hash
  const entry: Entry = { at: new Date().toISOString(), origin: req.headers.get("origin"), kind: String(body.kind ?? "event"), ...body };
  let integrity: { bytes: number; sha1: string } | undefined;
  const img = body.image as { base64?: string } | undefined;
  if (img?.base64) {
    const buf = Buffer.from(img.base64, "base64");
    integrity = { bytes: buf.length, sha1: crypto.createHash("sha1").update(buf).digest("hex") };
    entry.image = { ...(body.image as object), base64: undefined, received: integrity };
  }

  const all = read();
  all.push(entry);
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all.slice(-300), null, 1));
  return NextResponse.json({ ok: true, integrity }, { headers: CORS });
}
