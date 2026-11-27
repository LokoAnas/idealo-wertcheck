import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { ListingContext } from "../listing/decide";
import type { ListingMeta } from "../listing/schema";
import type { InputFile } from "../types";
import type { SessionState } from "./schema";

// Session store (SPEC §8). Website sessions live in memory for 2 hours. Sessions that come from the
// browser extension are "persistent": they are written to .cache/sessions/<id>.json and kept for
// 7 days since last use, so a tenant can come back to a listing after getting the lease
// (EXTENSION_SPEC §4.6). Holds normalized file payloads server-side, never in the browser.

const MEMORY_TTL_MS = 2 * 60 * 60 * 1000;
export const PERSISTENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Re-write a persistent session's file at most this often just to extend its life. */
const TOUCH_WRITE_MS = 10 * 60 * 1000;
export const MAX_FILES_PER_SESSION = 25;

export type Session = {
  id: string;
  files: InputFile[];
  createdAt: number;
  touchedAt: number;
  persistent?: boolean;
  listing?: ListingMeta;
  /** set by /api/extract for listing sessions; /api/price turns it into notices */
  context?: ListingContext;
  state?: SessionState;
  stateUpdatedAt?: number;
  /** last time the file on disk was written */
  savedAt?: number;
};

const g = globalThis as unknown as { __wertcheckSessions?: Map<string, Session> };
const sessions = (g.__wertcheckSessions ??= new Map<string, Session>());

/** Overridable so tests never touch the real folder. */
const dir = () => process.env.SESSIONS_DIR || path.join(process.cwd(), ".cache", "sessions");
const fileFor = (id: string) => path.join(dir(), `${id}.json`);
const validId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

const ttl = (s: Session) => (s.persistent ? PERSISTENT_TTL_MS : MEMORY_TTL_MS);
const expired = (s: Session, now: number) => now - s.touchedAt > ttl(s);

function persist(s: Session, now = Date.now()): void {
  if (!s.persistent) return;
  s.savedAt = now;
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(fileFor(s.id), JSON.stringify(s), { mode: 0o600 });
}

function sweep(now: number): void {
  for (const [id, s] of sessions) {
    if (expired(s, now)) {
      sessions.delete(id);
      if (s.persistent) fs.rmSync(fileFor(id), { force: true });
    }
  }
}

/** Remove expired session files that nobody has touched since a restart. */
export function sweepDisk(now = Date.now()): number {
  let removed = 0;
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir()).filter((n) => n.endsWith(".json"));
  } catch {
    return 0;
  }
  for (const n of names) {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir(), n), "utf8")) as Session;
      if (expired(s, now)) {
        fs.rmSync(path.join(dir(), n), { force: true });
        removed++;
      }
    } catch {
      fs.rmSync(path.join(dir(), n), { force: true }); // unreadable file: drop it
      removed++;
    }
  }
  return removed;
}

export function createSession(now = Date.now(), opts: { persistent?: boolean } = {}): Session {
  sweep(now);
  const s: Session = { id: randomUUID(), files: [], createdAt: now, touchedAt: now, persistent: opts.persistent };
  sessions.set(s.id, s);
  persist(s, now);
  return s;
}

export function getSession(id: string, now = Date.now()): Session | undefined {
  sweep(now);
  let s = sessions.get(id);
  if (!s && validId(id)) {
    // after a server restart: look on disk
    try {
      const loaded = JSON.parse(fs.readFileSync(fileFor(id), "utf8")) as Session;
      if (!expired(loaded, now)) {
        s = loaded;
        sessions.set(id, s);
      } else {
        fs.rmSync(fileFor(id), { force: true });
      }
    } catch {
      // not on disk
    }
  }
  if (s) {
    s.touchedAt = now;
    if (s.persistent && now - (s.savedAt ?? 0) > TOUCH_WRITE_MS) persist(s, now);
  }
  return s;
}

/** Write a persistent session after changing it. No-op for website sessions. */
export function saveSession(s: Session, now = Date.now()): void {
  s.touchedAt = now;
  persist(s, now);
}

export function setSessionState(id: string, state: SessionState, now = Date.now()): Session | undefined {
  const s = getSession(id, now);
  if (!s) return undefined;
  s.state = state;
  s.stateUpdatedAt = now;
  saveSession(s, now);
  return s;
}

export function removeFile(id: string, fileId: string): boolean {
  const s = getSession(id);
  if (!s) return false;
  const before = s.files.length;
  s.files = s.files.filter((f) => f.id !== fileId);
  if (s.files.length < before) saveSession(s);
  return s.files.length < before;
}

export function deleteSession(id: string): boolean {
  const had = sessions.delete(id);
  const file = validId(id) ? fileFor(id) : undefined;
  const onDisk = file ? fs.existsSync(file) : false;
  if (file) fs.rmSync(file, { force: true });
  return had || onDisk;
}

/** Test helper */
export function _clearSessions(): void {
  sessions.clear();
}
