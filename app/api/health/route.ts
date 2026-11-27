import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { readTokenState } from "@/lib/idealo/authProvider";
import { IdealoAuthError, IdealoDeniedError, listIdealoTools } from "@/lib/idealo/client";
import { sessionSummary, type SessionSummary } from "@/lib/idealo/session";
import { getUsage } from "@/lib/idealo/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// SPEC §4.3. Drives the StatusBadge in the header.
export type HealthStatus = "live" | "live_budget_warning" | "replay" | "not_connected";

export type HealthResponse = {
  /** idealo status; the AI setup is reported separately in `llm` */
  status: HealthStatus;
  llm: {
    provider: "gemini";
    keyPresent: boolean;
    /** MODEL_VISION and MODEL_FAST are both set (run npm run llm:models) */
    modelsConfigured: boolean;
    modelVision: string;
    modelFast: string;
  };
  idealo: {
    mode: "live" | "record" | "replay";
    tokenPresent: boolean;
    hasRefreshToken: boolean;
    accessTokenExpired: boolean | null;
    toolsListed: boolean | null; // null = not checked (replay mode)
    toolNames: string[];
    error?: string;
    /** login and refresh times, token expiry, whether the keep-alive scheduler is running */
    session: SessionSummary;
    usage: { used: number; budget: number };
  };
};

// listTools is cheap but not free; cache the outcome briefly.
let cache: { at: number; ok: boolean; names: string[]; error?: string } | null = null;
const CACHE_MS = 60_000;

async function checkTools() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  try {
    const tools = await listIdealoTools();
    cache = { at: Date.now(), ok: true, names: tools.map((t) => t.name) };
  } catch (err) {
    cache = {
      at: Date.now(),
      ok: false,
      names: [],
      error:
        err instanceof IdealoAuthError
          ? err.message
          : err instanceof IdealoDeniedError
            ? "idealo is refusing this account. Run npm run idealo:login"
            : "idealo didn't respond (" + (err instanceof Error ? err.name : "error") + ")",
    };
  }
  return cache;
}

export async function GET() {
  const env = getEnv();
  const token = readTokenState();
  const usage = getUsage();

  let toolsListed: boolean | null = null;
  let toolNames: string[] = [];
  let error: string | undefined;

  if (env.IDEALO_MODE !== "replay") {
    if (!token.tokenPresent) {
      toolsListed = false;
      error = "idealo not connected — run npm run idealo:login";
    } else {
      const res = await checkTools();
      toolsListed = res.ok;
      toolNames = res.names;
      error = res.error;
    }
  }

  let status: HealthStatus;
  if (env.IDEALO_MODE === "replay") status = "replay";
  else if (!toolsListed) status = "not_connected";
  else status = usage.warn ? "live_budget_warning" : "live";

  const body: HealthResponse = {
    status,
    llm: {
      provider: "gemini",
      keyPresent: Boolean(env.GEMINI_API_KEY),
      modelsConfigured: Boolean(env.MODEL_VISION && env.MODEL_FAST),
      modelVision: env.MODEL_VISION,
      modelFast: env.MODEL_FAST,
    },
    idealo: {
      mode: env.IDEALO_MODE,
      tokenPresent: token.tokenPresent,
      hasRefreshToken: token.hasRefreshToken,
      accessTokenExpired: token.accessTokenExpired,
      toolsListed,
      toolNames,
      error,
      session: sessionSummary(),
      usage: { used: usage.used, budget: usage.budget },
    },
  };
  return NextResponse.json(body);
}
