import { z } from "zod";

// Next.js loads .env.local itself. Scripts are started with
// `tsx --env-file-if-exists=.env.local` (see package.json), so process.env is
// populated in both cases and this module has no loader of its own.

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().default(""),
  // No defaults: model names change. `npm run llm:models` lists what the key can use and writes these.
  MODEL_VISION: z.string().default(""),
  MODEL_FAST: z.string().default(""),
  IDEALO_MCP_URL: z.string().url().default("https://mcp.idealo.com/mcp"),
  IDEALO_MARKETPLACE: z.string().default("DE"),
  IDEALO_OAUTH_CALLBACK_PORT: z.coerce.number().int().positive().default(6274),
  IDEALO_DAILY_BUDGET: z.coerce.number().int().positive().default(500),
  IDEALO_MODE: z.enum(["live", "record", "replay"]).default("live"),
  // browser: when a silent refresh is impossible, open the idealo login in your browser (at most every 30 min)
  IDEALO_AUTO_LOGIN: z.enum(["off", "browser"]).default("off"),
  APP_LOCALE_DEFAULT: z.enum(["en", "de"]).default("en"),
});

export type Env = z.infer<typeof EnvSchema>;

/** Read env fresh each call so edits to .env.local are picked up by scripts. */
export function getEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }
  return parsed.data;
}
