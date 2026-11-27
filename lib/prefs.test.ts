import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrefsSchema, readPrefs, writePrefs } from "./prefs";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "prefs-"));
  process.env.SESSIONS_DIR = path.join(dir, "sessions");
});
afterEach(() => {
  delete process.env.SESSIONS_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("display preferences", () => {
  it("start empty, keep what was written, and merge later writes", () => {
    expect(readPrefs()).toEqual({});
    writePrefs({ theme: "dark" });
    expect(readPrefs()).toEqual({ theme: "dark" });
    writePrefs({ theme: "light" });
    expect(readPrefs().theme).toBe("light");
  });

  it("only knows light and dark", () => {
    expect(PrefsSchema.safeParse({ theme: "purple" }).success).toBe(false);
    expect(PrefsSchema.safeParse({ theme: "dark" }).success).toBe(true);
  });

  it("a damaged file reads as no preference", () => {
    fs.writeFileSync(path.join(dir, "prefs.json"), "{nope");
    expect(readPrefs()).toEqual({});
  });
});
