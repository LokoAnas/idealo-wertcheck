import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { getEnv } from "../env";
import { FileOAuthProvider } from "./authProvider";
import { incrementUsage } from "./usage";
import { ensureFreshToken } from "./session";

// Singleton MCP client for the idealo server (SPEC §7.2).
// Rate limiting and caching are layered on top in Phase 1 (limiter.ts / cache.ts).

export class IdealoAuthError extends Error {
  constructor(message = "idealo session expired — run npm run idealo:login") {
    super(message);
    this.name = "IdealoAuthError";
  }
}

/** idealo refuses this account (AWS "explicit deny"): retrying can't help. */
export class IdealoDeniedError extends Error {
  constructor(message = "idealo refused access for this account") {
    super(message);
    this.name = "IdealoDeniedError";
  }
}

const DENIED = /not authorized|explicit deny|forbidden|access denied/i;

export type IdealoToolInfo = {
  name: string;
  description?: string;
  inputSchema: unknown;
};

let clientPromise: Promise<Client> | null = null;

const BACKOFF_MS = [1000, 3000]; // max 2 reconnect attempts

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Open a fresh connection. Throws IdealoAuthError when login is needed. */
export async function connectIdealo(): Promise<Client> {
  const env = getEnv();
  const provider = new FileOAuthProvider(env.IDEALO_OAUTH_CALLBACK_PORT);
  const transport = new StreamableHTTPClientTransport(new URL(env.IDEALO_MCP_URL), {
    authProvider: provider,
  });
  const client = new Client({ name: "idealo-wertcheck-concept", version: "0.1.0" });
  try {
    await client.connect(transport);
  } catch (err) {
    if (err instanceof UnauthorizedError || provider.needsLogin) {
      throw new IdealoAuthError();
    }
    throw err;
  }
  return client;
}

export function getIdealoClient(): Promise<Client> {
  if (!clientPromise) {
    clientPromise = connectIdealo().catch((err) => {
      clientPromise = null; // don't cache failures
      throw err;
    });
  }
  return clientPromise;
}

export async function resetIdealoClient(): Promise<void> {
  const p = clientPromise;
  clientPromise = null;
  if (p) {
    try {
      await (await p).close();
    } catch {
      // already closed or never connected
    }
  }
}

/** Run `fn` against the client; reconnect with backoff on transport errors. */
async function withClient<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt++) {
    try {
      // The gateway doesn't answer an expired token with 401, so the SDK never refreshes by itself.
      const fresh = await ensureFreshToken();
      if (fresh === "login_required") throw new IdealoAuthError();
      return await fn(await getIdealoClient());
    } catch (err) {
      if (err instanceof IdealoAuthError || err instanceof IdealoDeniedError) throw err;
      if (DENIED.test(err instanceof Error ? err.message : String(err))) throw new IdealoDeniedError();
      if (err instanceof UnauthorizedError) {
        await resetIdealoClient();
        throw new IdealoAuthError();
      }
      lastErr = err;
      await resetIdealoClient();
      if (attempt < BACKOFF_MS.length) await sleep(BACKOFF_MS[attempt]);
    }
  }
  throw lastErr;
}

export function listIdealoTools(): Promise<IdealoToolInfo[]> {
  return withClient(async (c) => {
    const res = await c.listTools();
    return res.tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    }));
  });
}

/** Raw tool call. Counts against the persistent daily budget. */
export function callIdealoTool(name: string, args: Record<string, unknown>) {
  return withClient(async (c) => {
    incrementUsage();
    return c.callTool({ name, arguments: args });
  });
}
