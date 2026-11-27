// Lists the Gemini models your key can use, picks one strong and one fast vision-capable model,
// verifies each with a tiny image request, and writes MODEL_VISION / MODEL_FAST to .env.local.
//   npm run llm:models              pick and write
//   npm run llm:models -- --dry-run pick, don't write
// Model names are never hardcoded in the app: they come from this script.
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { getEnv } from "../lib/env";

const DRY = process.argv.includes("--dry-run");
const ENV_FILE = path.join(process.cwd(), ".env.local");

type Cand = { name: string; tier: "pro" | "flash" | "flash-lite"; version: number; preview: boolean; display?: string; inputTokenLimit?: number };

// Not for describing flat photos: image/audio generation, live, TTS, embeddings, aliases that move, etc.
const EXCLUDE = /image|tts|audio|live|native|thinking|latest|customtools|computer|robotics|learnlm|embedding|aqa/i;

export function parseModel(raw: { name?: string; displayName?: string; inputTokenLimit?: number; supportedActions?: string[] }): Cand | undefined {
  const name = (raw.name ?? "").replace(/^models\//, "");
  if (!raw.supportedActions?.includes("generateContent")) return undefined;
  const m = name.match(/^gemini-(\d+(?:\.\d+)?)-(pro|flash-lite|flash)(?:-(.+))?$/);
  if (!m) return undefined;
  const suffix = m[3] ?? "";
  if (EXCLUDE.test(suffix)) return undefined;
  return {
    name,
    tier: m[2] as Cand["tier"],
    version: Number(m[1]),
    preview: /preview|exp/.test(suffix),
    display: raw.displayName,
    inputTokenLimit: raw.inputTokenLimit,
  };
}

/** Stable before preview, then newest version first. */
const byPreference = (a: Cand, b: Cand) => Number(a.preview) - Number(b.preview) || b.version - a.version || a.name.length - b.name.length;

export function rank(cands: Cand[], tiers: Cand["tier"][]): Cand[] {
  return tiers.flatMap((t) => cands.filter((c) => c.tier === t).sort(byPreference));
}

async function probe(ai: GoogleGenAI, model: string, jpeg: string): Promise<{ ok: true } | { ok: false; why: string }> {
  try {
    await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: "Reply with the single word OK." }, { inlineData: { mimeType: "image/jpeg", data: jpeg } }] }],
      config: { maxOutputTokens: 64 },
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number }).status;
    return { ok: false, why: `${status ?? ""} ${msg.replace(/\s+/g, " ").slice(0, 110)}`.trim() };
  }
}

function writeEnv(values: Record<string, string>): void {
  const lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8").split("\n") : [];
  for (const [k, v] of Object.entries(values)) {
    const i = lines.findIndex((l) => l.startsWith(`${k}=`));
    if (i >= 0) lines[i] = `${k}=${v}`;
    else lines.push(`${k}=${v}`);
  }
  fs.writeFileSync(ENV_FILE, lines.join("\n"));
}

async function main() {
  const key = getEnv().GEMINI_API_KEY;
  if (!key) {
    console.error("GEMINI_API_KEY is empty. Add it to .env.local first.");
    process.exit(1);
  }
  const ai = new GoogleGenAI({ apiKey: key });

  const all: Awaited<ReturnType<typeof parseModel>>[] = [];
  let total = 0;
  for await (const m of await ai.models.list({ config: { pageSize: 100 } })) {
    total++;
    all.push(parseModel(m));
  }
  const cands = all.filter((c): c is Cand => Boolean(c));
  console.log(`${total} models visible to this key, ${cands.length} Gemini text+vision candidates:\n`);
  for (const c of [...cands].sort((a, b) => a.tier.localeCompare(b.tier) || byPreference(a, b))) {
    console.log(`  ${c.name.padEnd(36)} ${c.tier.padEnd(10)} v${c.version}${c.preview ? "  preview" : ""}`);
  }

  const jpeg = (await sharp({ create: { width: 16, height: 16, channels: 3, background: "#888" } }).jpeg().toBuffer()).toString("base64");

  async function choose(role: string, tiers: Cand["tier"][]): Promise<string | undefined> {
    console.log(`\n${role}: trying in order (stable before preview, newest first)`);
    for (const c of rank(cands, tiers).slice(0, 8)) {
      const r = await probe(ai, c.name, jpeg);
      console.log(`  ${r.ok ? "✓" : "✗"} ${c.name}${r.ok ? "" : "  " + r.why}`);
      if (r.ok) return c.name;
    }
    return undefined;
  }

  const vision = await choose("MODEL_VISION (stronger: pro, then flash)", ["pro", "flash"]);
  const fast = await choose("MODEL_FAST (cheap: flash-lite, then flash)", ["flash-lite", "flash"]);
  if (!vision || !fast) {
    console.error("\nCouldn't find a working model for " + [!vision && "MODEL_VISION", !fast && "MODEL_FAST"].filter(Boolean).join(" and ") + ". Nothing written.");
    process.exit(1);
  }
  console.log(`\nMODEL_VISION=${vision}\nMODEL_FAST=${fast}`);
  if (DRY) return console.log("\n(dry run: .env.local not changed)");
  writeEnv({ MODEL_VISION: vision, MODEL_FAST: fast });
  console.log("\nWritten to .env.local. Restart the dev server to pick them up.");
}

// Only run when executed directly (the ranking helpers are unit-tested).
if (process.argv[1]?.endsWith("llm-models.ts")) {
  main().catch((err) => {
    console.error("llm:models failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
