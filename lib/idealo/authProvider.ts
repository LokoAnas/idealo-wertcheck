import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";

// File-backed OAuth provider (SPEC §7.2). Persists dynamic client registration
// and tokens to .idealo-auth.json (gitignored).

/** Where the session lives. Overridable so tests never touch the real file. */
export const authFile = () => process.env.IDEALO_AUTH_FILE || path.join(process.cwd(), ".idealo-auth.json");

/** A refresh that failed for good vs. one that may work next time. */
export type RefreshFailure = {
  at: number;
  /** expired: idealo rejected the refresh token, only a new login helps. network/other: try again. */
  kind: "expired" | "network" | "other";
  message: string;
  /** which tokens it concerned: a newer login clears it */
  tokensSavedAt?: number;
};

type AuthStore = {
  clientInformation?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  /** ms epoch when `tokens` were saved (login or refresh) */
  tokensSavedAt?: number;
  /** ms epoch of the last interactive login (browser approval) */
  loggedInAt?: number;
  /** ms epoch of the last silent refresh with the refresh token */
  lastRefreshAt?: number;
  refreshFailure?: RefreshFailure;
  codeVerifier?: string;
  state?: string;
};

function readStore(): AuthStore {
  try {
    return JSON.parse(fs.readFileSync(authFile(), "utf8")) as AuthStore;
  } catch {
    return {};
  }
}

function writeStore(patch: Partial<AuthStore>): void {
  const next = { ...readStore(), ...patch };
  fs.writeFileSync(authFile(), JSON.stringify(next, null, 2), { mode: 0o600 });
}

/** exp claim (ms epoch) of a JWT access token, without verifying anything. */
export function jwtExpiryMs(token: string | undefined): number | undefined {
  const part = token?.split(".")[1];
  if (!part) return undefined;
  try {
    const exp = (JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { exp?: unknown }).exp;
    return typeof exp === "number" ? exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

export type SessionInfo = {
  tokenPresent: boolean;
  hasRefreshToken: boolean;
  tokensSavedAt?: number;
  loggedInAt?: number;
  lastRefreshAt?: number;
  /** when the access token stops working (ms epoch): exp claim, else saved time + expires_in */
  expiresAt?: number;
  refreshFailure?: RefreshFailure;
};

export function readSessionInfo(): SessionInfo {
  const s = readStore();
  const t = s.tokens;
  if (!t?.access_token) return { tokenPresent: false, hasRefreshToken: false, refreshFailure: s.refreshFailure };
  const expiresAt =
    jwtExpiryMs(t.access_token) ??
    (typeof t.expires_in === "number" && s.tokensSavedAt ? s.tokensSavedAt + t.expires_in * 1000 : undefined);
  return {
    tokenPresent: true,
    hasRefreshToken: Boolean(t.refresh_token),
    tokensSavedAt: s.tokensSavedAt,
    loggedInAt: s.loggedInAt,
    lastRefreshAt: s.lastRefreshAt,
    expiresAt,
    refreshFailure: s.refreshFailure,
  };
}

export function markLoggedIn(now = Date.now()): void {
  writeStore({ loggedInAt: now, lastRefreshAt: undefined, refreshFailure: undefined });
}
export function recordRefreshSuccess(now = Date.now()): void {
  writeStore({ lastRefreshAt: now, refreshFailure: undefined });
}
export function recordRefreshFailure(kind: RefreshFailure["kind"], message: string, now = Date.now()): void {
  writeStore({ refreshFailure: { at: now, kind, message: message.slice(0, 200), tokensSavedAt: readStore().tokensSavedAt } });
}

/** Token state for the health check, without touching the network. */
export function readTokenState(): {
  tokenPresent: boolean;
  hasRefreshToken: boolean;
  accessTokenExpired: boolean | null;
} {
  const i = readSessionInfo();
  if (!i.tokenPresent) return { tokenPresent: false, hasRefreshToken: false, accessTokenExpired: null };
  return {
    tokenPresent: true,
    hasRefreshToken: i.hasRefreshToken,
    accessTokenExpired: i.expiresAt === undefined ? null : Date.now() > i.expiresAt,
  };
}

export function clearStoredAuth(): void {
  try {
    fs.rmSync(authFile());
  } catch {
    // nothing to clear
  }
}

export class FileOAuthProvider implements OAuthClientProvider {
  /** Set when the SDK asked for a (re-)login that we can't do non-interactively. */
  needsLogin = false;

  constructor(
    private readonly callbackPort: number,
    /** Login script passes a handler that opens the browser. Runtime passes none. */
    private readonly onRedirect?: (url: URL) => void | Promise<void>,
  ) {}

  get redirectUrl(): string {
    return `http://localhost:${this.callbackPort}/callback`;
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      // generic name only: nothing about the user or project goes to the server
      client_name: "idealo Wertcheck (concept)",
      redirect_uris: [this.redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none", // public client + PKCE
    };
  }

  state(): string {
    const state = crypto.randomBytes(16).toString("hex");
    writeStore({ state });
    return state;
  }

  expectedState(): string | undefined {
    return readStore().state;
  }

  clientInformation(): OAuthClientInformationMixed | undefined {
    return readStore().clientInformation;
  }

  saveClientInformation(info: OAuthClientInformationMixed): void {
    writeStore({ clientInformation: info });
  }

  tokens(): OAuthTokens | undefined {
    return readStore().tokens;
  }

  saveTokens(tokens: OAuthTokens): void {
    writeStore({ tokens, tokensSavedAt: Date.now() });
  }

  async redirectToAuthorization(url: URL): Promise<void> {
    this.needsLogin = true;
    if (this.onRedirect) await this.onRedirect(url);
    // no handler: no-op, the SDK then throws UnauthorizedError to the caller
  }

  saveCodeVerifier(codeVerifier: string): void {
    writeStore({ codeVerifier });
  }

  codeVerifier(): string {
    const v = readStore().codeVerifier;
    if (!v) throw new Error("No PKCE code verifier saved; run npm run idealo:login");
    return v;
  }

  invalidateCredentials(scope: "all" | "client" | "tokens" | "verifier" | "discovery"): void {
    const s = readStore();
    if (scope === "all") return clearStoredAuth();
    if (scope === "client") delete s.clientInformation;
    if (scope === "tokens") {
      delete s.tokens;
      delete s.tokensSavedAt;
    }
    if (scope === "verifier") delete s.codeVerifier;
    fs.writeFileSync(authFile(), JSON.stringify(s, null, 2), { mode: 0o600 });
  }
}
