import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import { getEnv } from "../env";
import { errType, log } from "../log";
import { FileOAuthProvider, readSessionInfo, recordRefreshFailure, recordRefreshSuccess, type SessionInfo } from "./authProvider";

// Keeps the idealo session alive (SPEC §7.2).
//
// Why this exists: the idealo gateway answers an EXPIRED access token with a 403 "explicit deny", not a
// 401. The MCP SDK only refreshes on a 401, so it kept sending the dead token and every call was refused
// until someone logged in again. Fix: refresh with the refresh token BEFORE the access token runs out
// (silent, no browser), and only fall back to an interactive login when idealo rejects the refresh token.

/** Refresh when this much (or less) of the access token's life is left. Tokens live about an hour. */
export const REFRESH_MARGIN_MS = 10 * 60_000;
/** How often the scheduler looks. */
export const CHECK_INTERVAL_MS = 60_000;
/** At most one automatic browser login per this long (IDEALO_AUTO_LOGIN=browser). */
export const AUTO_LOGIN_COOLDOWN_MS = 30 * 60_000;

export type EnsureOutcome =
  | "fresh" // plenty of time left, nothing done
  | "refreshed" // silently renewed with the refresh token
  | "login_required" // idealo rejected the refresh token (or none is stored): a login is needed
  | "no_tokens" // never logged in
  | "error"; // refresh failed for a passing reason (network): will be tried again

export type SessionDeps = {
  now?: () => number;
  /** performs the OAuth refresh; "REDIRECT" means a browser login would be needed */
  refresh?: () => Promise<"AUTHORIZED" | "REDIRECT">;
  read?: () => SessionInfo;
  marginMs?: number;
};

const defaultRefresh = async () => {
  const env = getEnv();
  return auth(new FileOAuthProvider(env.IDEALO_OAUTH_CALLBACK_PORT), { serverUrl: env.IDEALO_MCP_URL });
};

const g = globalThis as unknown as { __idealoRefresh?: Promise<EnsureOutcome> | null; __idealoKeepAlive?: KeepAlive | null };

/** idealo (via the SDK) told us the refresh token is no good, as opposed to a network hiccup. */
export function isDefinitiveRefreshError(err: unknown): boolean {
  const text = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return /invalid_grant|invalid_client|invalid_token|unauthorized_client|expired|revoked|InvalidGrant/i.test(text);
}

/**
 * Make sure the access token is good for the next few minutes. Cheap when it is (a file read).
 * Concurrent callers share one refresh.
 */
export function ensureFreshToken(deps: SessionDeps = {}, opts: { force?: boolean } = {}): Promise<EnsureOutcome> {
  const now = deps.now ?? Date.now;
  const info = (deps.read ?? readSessionInfo)();
  if (!info.tokenPresent) return Promise.resolve("no_tokens");

  // A definitive failure was recorded for exactly these tokens: don't hammer idealo's token endpoint.
  const f = info.refreshFailure;
  if (f?.kind === "expired" && f.tokensSavedAt === info.tokensSavedAt && !opts.force) return Promise.resolve("login_required");

  const margin = deps.marginMs ?? REFRESH_MARGIN_MS;
  const remaining = info.expiresAt === undefined ? 0 : info.expiresAt - now();
  if (!opts.force && info.expiresAt !== undefined && remaining > margin) return Promise.resolve("fresh");

  if (g.__idealoRefresh) return g.__idealoRefresh;
  const run = (async (): Promise<EnsureOutcome> => {
    try {
      const result = await (deps.refresh ?? defaultRefresh)();
      if (result === "AUTHORIZED") {
        recordRefreshSuccess(now());
        return "refreshed";
      }
      recordRefreshFailure("expired", "idealo needs a new login (no usable refresh token)", now());
      return "login_required";
    } catch (err) {
      if (isDefinitiveRefreshError(err)) {
        recordRefreshFailure("expired", err instanceof Error ? err.message : "refresh rejected", now());
        return "login_required";
      }
      recordRefreshFailure("network", errType(err), now());
      return "error";
    }
  })().finally(() => {
    g.__idealoRefresh = null;
  });
  g.__idealoRefresh = run;
  return run;
}

// ── scheduler ────────────────────────────────────────────────────────────────

export type KeepAlive = { stop: () => void; tick: () => Promise<EnsureOutcome | "skipped"> };

export type KeepAliveDeps = SessionDeps & {
  intervalMs?: number;
  /** opens the interactive login; injected in tests */
  login?: () => Promise<void>;
  /** replay mode makes no idealo calls: nothing to keep alive */
  enabled?: () => boolean;
};

async function defaultLogin(): Promise<void> {
  const { runLogin } = await import("./login");
  const open = (await import("open")).default;
  await runLogin({ onUrl: (url) => void open(url.toString()) });
}

/**
 * Check the session every minute and refresh it ahead of expiry. When idealo rejects the refresh token
 * and IDEALO_AUTO_LOGIN=browser, open the login page (at most every 30 minutes). Started once per
 * server process.
 */
export function startKeepAlive(deps: KeepAliveDeps = {}): KeepAlive {
  if (g.__idealoKeepAlive) return g.__idealoKeepAlive;

  const now = deps.now ?? Date.now;
  let lastAutoLogin = 0;
  let loginRunning = false;
  let warnedAt = 0;

  const maybeAutoLogin = async () => {
    if (getEnv().IDEALO_AUTO_LOGIN !== "browser" || loginRunning || now() - lastAutoLogin < AUTO_LOGIN_COOLDOWN_MS) return;
    lastAutoLogin = now();
    loginRunning = true;
    log("idealo_auto_login_started");
    try {
      await (deps.login ?? defaultLogin)();
      log("idealo_auto_login_done");
    } catch (err) {
      log("idealo_auto_login_failed", { type: errType(err) });
    } finally {
      loginRunning = false;
    }
  };

  const tick = async (): Promise<EnsureOutcome | "skipped"> => {
    if (!(deps.enabled ?? (() => getEnv().IDEALO_MODE !== "replay"))() || loginRunning) return "skipped";
    const outcome = await ensureFreshToken(deps);
    if (outcome === "refreshed") {
      const left = (deps.read ?? readSessionInfo)().expiresAt;
      log("idealo_token_refreshed", { minutes_left: left ? Math.round((left - now()) / 60_000) : undefined });
    } else if (outcome === "login_required" || outcome === "no_tokens") {
      if (now() - warnedAt > 60 * 60_000) {
        warnedAt = now();
        log("idealo_login_required", { hint: "run npm run idealo:login" });
      }
      await maybeAutoLogin();
    } else if (outcome === "error") {
      log("idealo_refresh_failed_will_retry");
    }
    return outcome;
  };

  const timer = setInterval(() => void tick().catch(() => {}), deps.intervalMs ?? CHECK_INTERVAL_MS);
  timer.unref?.(); // never keeps the process alive
  setTimeout(() => void tick().catch(() => {}), 1500).unref?.(); // first check shortly after start

  const ka: KeepAlive = {
    tick,
    stop: () => {
      clearInterval(timer);
      g.__idealoKeepAlive = null;
    },
  };
  g.__idealoKeepAlive = ka;
  return ka;
}

export const keepAliveRunning = () => Boolean(g.__idealoKeepAlive);

export type SessionSummary = {
  loggedInAt?: number;
  lastRefreshAt?: number;
  /** when the access token stops working (ms epoch) */
  expiresAt?: number;
  secondsLeft?: number;
  /** only a new login helps: no tokens, or idealo rejected the refresh token */
  loginRequired: boolean;
  keepAlive: boolean;
  autoLogin: "off" | "browser";
};

/** For /api/health and the badge. */
export function sessionSummary(now = Date.now()): SessionSummary {
  const i = readSessionInfo();
  const loginRequired =
    !i.tokenPresent || (i.refreshFailure?.kind === "expired" && i.refreshFailure.tokensSavedAt === i.tokensSavedAt);
  return {
    loggedInAt: i.loggedInAt,
    lastRefreshAt: i.lastRefreshAt,
    expiresAt: i.expiresAt,
    secondsLeft: i.expiresAt === undefined ? undefined : Math.round((i.expiresAt - now) / 1000),
    loginRequired,
    keepAlive: keepAliveRunning(),
    autoLogin: getEnv().IDEALO_AUTO_LOGIN,
  };
}
