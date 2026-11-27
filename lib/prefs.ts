import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

// Display preferences, shared by the website and the extension panel. They live on the server because the
// panel's browser storage is separate from the website's. One local user, so a single file.
export const PrefsSchema = z.object({ theme: z.enum(["light", "dark"]).optional() });
export type Prefs = z.infer<typeof PrefsSchema>;

const file = () => path.join(process.env.SESSIONS_DIR ? path.dirname(process.env.SESSIONS_DIR) : path.join(process.cwd(), ".cache"), "prefs.json");

export function readPrefs(): Prefs {
  try {
    return PrefsSchema.parse(JSON.parse(fs.readFileSync(file(), "utf8")));
  } catch {
    return {};
  }
}

export function writePrefs(patch: Prefs): Prefs {
  const next = { ...readPrefs(), ...patch };
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(next));
  return next;
}
