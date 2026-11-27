import http from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { getEnv } from "../env";
import { FileOAuthProvider, markLoggedIn } from "./authProvider";

// Interactive idealo login (OAuth + PKCE with a local callback). Shared by `npm run idealo:login`
// and the optional auto-login of the keep-alive scheduler (IDEALO_AUTO_LOGIN=browser).

const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;

function waitForCode(port: number, expectedState: () => string | undefined) {
  let resolveCode!: (c: string) => void;
  let rejectCode!: (e: Error) => void;
  const code = new Promise<string>((res, rej) => {
    resolveCode = res;
    rejectCode = rej;
  });
  code.catch(() => {}); // no unhandled rejection if it fails before we await it

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${port}`);
    if (url.pathname !== "/callback") {
      res.writeHead(404).end();
      return;
    }
    const err = url.searchParams.get("error");
    const authCode = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const want = expectedState();
    res.writeHead(err || !authCode || (want && state !== want) ? 400 : 200, { "content-type": "text/plain; charset=utf-8" });
    if (err) {
      res.end(`idealo login failed: ${err}. You can close this tab.`);
      rejectCode(new Error(`Authorization error: ${err}`));
    } else if (!authCode || (want && state !== want)) {
      res.end("Invalid callback (missing code or state mismatch).");
      rejectCode(new Error("Invalid OAuth callback (missing code or state mismatch)"));
    } else {
      res.end("idealo connected. You can close this tab and return to the app.");
      resolveCode(authCode);
    }
  });

  const ready = new Promise<void>((res, rej) => {
    server.once("error", rej);
    server.listen(port, "127.0.0.1", () => res());
  });
  const timer = setTimeout(() => rejectCode(new Error("Timed out waiting for the browser login (5 min)")), LOGIN_TIMEOUT_MS);
  return { ready, code, close: () => (clearTimeout(timer), server.close()) };
}

export type LoginResult = { tools: string[]; alreadyAuthorized: boolean };

/**
 * Sign in to idealo. `onUrl` receives the authorize URL (print it, open it, …).
 * Resolves with the tool names once the saved session works.
 */
export async function runLogin(opts: { onUrl: (url: URL) => void | Promise<void>; onWaiting?: () => void }): Promise<LoginResult> {
  const env = getEnv();
  const port = env.IDEALO_OAUTH_CALLBACK_PORT;
  const serverUrl = new URL(env.IDEALO_MCP_URL);
  const provider = new FileOAuthProvider(port, opts.onUrl);

  const listener = waitForCode(port, () => provider.expectedState());
  await listener.ready;
  try {
    const transport = new StreamableHTTPClientTransport(serverUrl, { authProvider: provider });
    const client = new Client({ name: "idealo-wertcheck-concept", version: "0.1.0" });
    let alreadyAuthorized = false;
    try {
      await client.connect(transport);
      alreadyAuthorized = true; // stored tokens still valid
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) throw err;
      opts.onWaiting?.();
      await transport.finishAuth(await listener.code);
    }
    await client.close().catch(() => {});

    // Verify with a fresh connection using the saved tokens.
    const verify = new Client({ name: "idealo-wertcheck-concept", version: "0.1.0" });
    await verify.connect(new StreamableHTTPClientTransport(serverUrl, { authProvider: new FileOAuthProvider(port) }));
    const { tools } = await verify.listTools();
    await verify.close().catch(() => {});

    markLoggedIn();
    return { tools: tools.map((t) => t.name), alreadyAuthorized };
  } finally {
    listener.close();
  }
}
