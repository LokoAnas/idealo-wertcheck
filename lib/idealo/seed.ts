import fs from "node:fs";
import path from "node:path";
import { authFile } from "./authProvider";

/**
 * Hosted setup: write the idealo session from IDEALO_AUTH_JSON_B64 to the auth file, once.
 * An existing file wins, because it holds the newest refreshed tokens.
 * Returns true when it wrote the file.
 */
export function seedAuthFromEnv(): boolean {
  const b64 = process.env.IDEALO_AUTH_JSON_B64;
  if (!b64) return false;
  const file = authFile();
  if (fs.existsSync(file)) return false;
  try {
    const json = Buffer.from(b64, "base64").toString("utf8");
    JSON.parse(json); // refuse anything that is not JSON
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, json, { mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}
