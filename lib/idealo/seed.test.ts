import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { seedAuthFromEnv } from "./seed";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "seed-"));
  process.env.IDEALO_AUTH_FILE = path.join(dir, "data", "auth.json");
});
afterEach(() => {
  delete process.env.IDEALO_AUTH_FILE;
  delete process.env.IDEALO_AUTH_JSON_B64;
  fs.rmSync(dir, { recursive: true, force: true });
});

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64");

describe("seeding the idealo session on a hosted server", () => {
  it("writes the file once from the env variable", () => {
    process.env.IDEALO_AUTH_JSON_B64 = b64({ tokens: { access_token: "a" } });
    expect(seedAuthFromEnv()).toBe(true);
    expect(JSON.parse(fs.readFileSync(process.env.IDEALO_AUTH_FILE!, "utf8")).tokens.access_token).toBe("a");
  });

  it("never overwrites an existing file (it holds the newest tokens)", () => {
    process.env.IDEALO_AUTH_JSON_B64 = b64({ tokens: { access_token: "old" } });
    seedAuthFromEnv();
    fs.writeFileSync(process.env.IDEALO_AUTH_FILE!, JSON.stringify({ tokens: { access_token: "newer" } }));
    expect(seedAuthFromEnv()).toBe(false);
    expect(JSON.parse(fs.readFileSync(process.env.IDEALO_AUTH_FILE!, "utf8")).tokens.access_token).toBe("newer");
  });

  it("does nothing without the variable and ignores junk", () => {
    expect(seedAuthFromEnv()).toBe(false);
    process.env.IDEALO_AUTH_JSON_B64 = Buffer.from("not json").toString("base64");
    expect(seedAuthFromEnv()).toBe(false);
    expect(fs.existsSync(process.env.IDEALO_AUTH_FILE!)).toBe(false);
  });
});
