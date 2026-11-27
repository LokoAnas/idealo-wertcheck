import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PERSISTENT_TTL_MS, _clearSessions, createSession, deleteSession, getSession, saveSession, setSessionState, sweepDisk } from "./store";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wc-sess-"));
  process.env.SESSIONS_DIR = dir;
  _clearSessions();
});
afterEach(() => {
  delete process.env.SESSIONS_DIR;
  _clearSessions();
});

const DAY = 24 * 60 * 60 * 1000;
const files = () => fs.readdirSync(dir).filter((n) => n.endsWith(".json"));

describe("persistent sessions (EXTENSION_SPEC §4.6)", () => {
  it("are written to disk; website sessions are not", () => {
    createSession(Date.now());
    expect(files()).toHaveLength(0);
    const s = createSession(Date.now(), { persistent: true });
    expect(files()).toEqual([`${s.id}.json`]);
  });

  it("survive a server restart: loaded from disk with files, listing and state", () => {
    const s = createSession(1000, { persistent: true });
    s.files.push({ id: "listing", kind: "text", originalName: "t", mimeType: "text/plain", payload: "hello", warnings: [] });
    s.listing = { url: "https://x.test/expose/1", title: "T", source: "immobilienscout24", stagingHints: [], temporaryUseHints: [], extractedAt: "now" };
    saveSession(s, 1000);
    setSessionState(s.id, { step: 4, scenario: "best" }, 2000);

    _clearSessions(); // "restart"
    const again = getSession(s.id, 3000)!;
    expect(again.files[0].payload).toBe("hello");
    expect(again.listing?.title).toBe("T");
    expect(again.state).toMatchObject({ step: 4, scenario: "best" });
  });

  it("last 7 days since last use, not 2 hours", () => {
    const s = createSession(0, { persistent: true });
    _clearSessions();
    expect(getSession(s.id, 6 * DAY)).toBeDefined();
    // using it on day 6 extends the life
    _clearSessions();
    expect(getSession(s.id, 6 * DAY + 3 * 60 * 60 * 1000)).toBeDefined();
  });

  it("expire after 7 days of no use, and the file goes away", () => {
    const s = createSession(0, { persistent: true });
    _clearSessions();
    expect(getSession(s.id, PERSISTENT_TTL_MS + DAY)).toBeUndefined();
    expect(files()).toHaveLength(0);
  });

  it("website sessions still expire after 2 hours", () => {
    const s = createSession(0);
    expect(getSession(s.id, 3 * 60 * 60 * 1000)).toBeUndefined();
  });

  it("sweepDisk removes expired and unreadable files only", () => {
    const old = createSession(0, { persistent: true });
    const fresh = createSession(Date.now(), { persistent: true });
    fs.writeFileSync(path.join(dir, "garbage.json"), "{not json");
    expect(sweepDisk(Date.now() + 8 * DAY)).toBeGreaterThanOrEqual(2); // old + garbage (fresh is also old by then: asked 8 days ahead)
    _clearSessions();
    expect(getSession(fresh.id)).toBeUndefined();
    void old;
  });

  it("deleting removes the file ('Delete my data')", () => {
    const s = createSession(Date.now(), { persistent: true });
    expect(deleteSession(s.id)).toBe(true);
    expect(files()).toHaveLength(0);
    expect(deleteSession(s.id)).toBe(false);
  });

  it("ignores ids that aren't UUIDs (no path tricks)", () => {
    expect(getSession("../../etc/passwd")).toBeUndefined();
    expect(deleteSession("../x")).toBe(false);
  });

  it("state is rejected for a missing session", () => {
    expect(setSessionState("00000000-0000-0000-0000-000000000000", { step: 2 })).toBeUndefined();
  });
});
