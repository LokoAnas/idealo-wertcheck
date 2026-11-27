import { beforeEach, describe, expect, it } from "vitest";
import { _clearSessions, createSession, deleteSession, getSession, removeFile } from "./store";
import type { InputFile } from "../types";

const file = (id: string): InputFile => ({ id, kind: "text", originalName: id, mimeType: "text/plain", payload: "x", warnings: [] });

describe("session store", () => {
  beforeEach(_clearSessions);

  it("expires after 2 hours of inactivity; access extends the life", () => {
    const t0 = 1_000_000;
    const s = createSession(t0);
    expect(getSession(s.id, t0 + 119 * 60_000)).toBeDefined();
    expect(getSession(s.id, t0 + 119 * 60_000 + 119 * 60_000)).toBeDefined(); // touched again
    expect(getSession(s.id, t0 + 119 * 60_000 + 119 * 60_000 + 121 * 60_000)).toBeUndefined();
  });

  it("removes a file and deletes the session", () => {
    const s = createSession();
    s.files.push(file("a"), file("b"));
    expect(removeFile(s.id, "a")).toBe(true);
    expect(removeFile(s.id, "a")).toBe(false);
    expect(getSession(s.id)?.files.map((f) => f.id)).toEqual(["b"]);
    expect(deleteSession(s.id)).toBe(true);
    expect(getSession(s.id)).toBeUndefined();
  });
});
