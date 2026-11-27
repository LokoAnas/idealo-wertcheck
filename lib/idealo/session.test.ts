import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jwtExpiryMs, markLoggedIn, readSessionInfo, readTokenState } from "./authProvider";
import { AUTO_LOGIN_COOLDOWN_MS, REFRESH_MARGIN_MS, ensureFreshToken, isDefinitiveRefreshError, sessionSummary, startKeepAlive } from "./session";

// The auth file is redirected to a temp file: the real session is never touched.
let file: string;
const jwt = (expSeconds: number) => `h.${Buffer.from(JSON.stringify({ exp: expSeconds })).toString("base64url")}.s`;
const NOW = 1_800_000_000_000; // fixed clock, ms

function writeAuth(over: Record<string, unknown> = {}, expiresInMs = 3_600_000, savedAt = NOW) {
  fs.writeFileSync(
    file,
    JSON.stringify({
      tokens: { access_token: jwt((savedAt + expiresInMs) / 1000), refresh_token: "r", token_type: "Bearer", expires_in: 3600 },
      tokensSavedAt: savedAt,
      ...over,
    }),
  );
}

beforeEach(() => {
  file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wc-auth-")), "auth.json");
  process.env.IDEALO_AUTH_FILE = file;
  vi.spyOn(console, "log").mockImplementation(() => {});
  (globalThis as { __idealoKeepAlive?: unknown }).__idealoKeepAlive = null;
  (globalThis as { __idealoRefresh?: unknown }).__idealoRefresh = null;
});
afterEach(() => {
  (globalThis as { __idealoKeepAlive?: { stop(): void } | null }).__idealoKeepAlive?.stop();
  delete process.env.IDEALO_AUTH_FILE;
  delete process.env.IDEALO_AUTO_LOGIN;
  vi.restoreAllMocks();
});

describe("what the app knows about the session", () => {
  it("reads expiry from the token's exp claim, falling back to saved time + expires_in", () => {
    expect(jwtExpiryMs(jwt(1_800_003_600))).toBe(1_800_003_600_000);
    expect(jwtExpiryMs("not-a-jwt")).toBeUndefined();
    writeAuth();
    expect(readSessionInfo().expiresAt).toBe(NOW + 3_600_000);
    fs.writeFileSync(file, JSON.stringify({ tokens: { access_token: "opaque", refresh_token: "r", token_type: "Bearer", expires_in: 1800 }, tokensSavedAt: NOW }));
    expect(readSessionInfo().expiresAt).toBe(NOW + 1_800_000);
  });

  it("remembers the last login and the last silent refresh", () => {
    writeAuth();
    markLoggedIn(NOW - 5000);
    expect(readSessionInfo()).toMatchObject({ loggedInAt: NOW - 5000, tokenPresent: true, hasRefreshToken: true });
  });

  it("an expired token shows as expired in the health check", () => {
    writeAuth({}, -1000, Date.now() - 4_000_000);
    expect(readTokenState().accessTokenExpired).toBe(true);
    writeAuth({}, 3_600_000, Date.now());
    expect(readTokenState().accessTokenExpired).toBe(false);
  });
});

describe("ensureFreshToken: refresh BEFORE the token runs out", () => {
  it("does nothing while there is plenty of time left", async () => {
    writeAuth();
    const refresh = vi.fn();
    expect(await ensureFreshToken({ now: () => NOW, refresh })).toBe("fresh");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes silently once inside the margin, and records it", async () => {
    writeAuth({}, 3_600_000);
    const refresh = vi.fn().mockResolvedValue("AUTHORIZED");
    const at = NOW + 3_600_000 - REFRESH_MARGIN_MS + 1000; // 9 min 59 s left
    expect(await ensureFreshToken({ now: () => at, refresh })).toBe("refreshed");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(readSessionInfo().lastRefreshAt).toBe(at);
  });

  it("refreshes an already expired token (the case that used to end in 'explicit deny')", async () => {
    writeAuth({}, 3_600_000);
    const refresh = vi.fn().mockResolvedValue("AUTHORIZED");
    expect(await ensureFreshToken({ now: () => NOW + 7_200_000, refresh })).toBe("refreshed");
  });

  it("concurrent callers share ONE refresh", async () => {
    writeAuth({}, 60_000);
    let release!: () => void;
    const refresh = vi.fn(() => new Promise<"AUTHORIZED">((r) => (release = () => r("AUTHORIZED"))));
    const calls = [1, 2, 3, 4].map(() => ensureFreshToken({ now: () => NOW, refresh }));
    release();
    expect(await Promise.all(calls)).toEqual(["refreshed", "refreshed", "refreshed", "refreshed"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("never logged in → no_tokens, no attempt", async () => {
    const refresh = vi.fn();
    expect(await ensureFreshToken({ refresh })).toBe("no_tokens");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("idealo rejecting the refresh token means a login is needed, and we stop hammering it", async () => {
    writeAuth({}, 60_000);
    const refresh = vi.fn().mockRejectedValue(Object.assign(new Error("invalid_grant: Refresh Token has been revoked"), { name: "InvalidGrantError" }));
    expect(await ensureFreshToken({ now: () => NOW, refresh })).toBe("login_required");
    expect(readSessionInfo().refreshFailure).toMatchObject({ kind: "expired" });
    expect(sessionSummary().loginRequired).toBe(true);

    // asked again: answered from the record, no second call to idealo
    expect(await ensureFreshToken({ now: () => NOW + 1000, refresh })).toBe("login_required");
    expect(refresh).toHaveBeenCalledTimes(1);

    // a new login (new tokens) clears it
    writeAuth({}, 3_600_000, NOW + 5000);
    markLoggedIn(NOW + 5000);
    expect(sessionSummary().loginRequired).toBe(false);
    expect(await ensureFreshToken({ now: () => NOW + 6000, refresh })).toBe("fresh");
  });

  it("a REDIRECT result (no usable refresh token) also means a login is needed", async () => {
    writeAuth({}, 60_000);
    expect(await ensureFreshToken({ now: () => NOW, refresh: async () => "REDIRECT" })).toBe("login_required");
  });

  it("a network hiccup is retried next time, never recorded as 'login needed'", async () => {
    writeAuth({}, 60_000);
    const refresh = vi.fn().mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValue("AUTHORIZED");
    expect(await ensureFreshToken({ now: () => NOW, refresh })).toBe("error");
    expect(readSessionInfo().refreshFailure).toMatchObject({ kind: "network" });
    expect(sessionSummary().loginRequired).toBe(false);
    expect(await ensureFreshToken({ now: () => NOW + 1000, refresh })).toBe("refreshed");
  });

  it("tells a rejected refresh token from a passing error", () => {
    expect(isDefinitiveRefreshError(new Error("invalid_grant"))).toBe(true);
    expect(isDefinitiveRefreshError(new Error("Token has been revoked"))).toBe(true);
    expect(isDefinitiveRefreshError(new TypeError("fetch failed"))).toBe(false);
  });
});

describe("keep-alive scheduler", () => {
  it("checks on an interval and refreshes ahead of expiry, without a browser", async () => {
    vi.useFakeTimers();
    writeAuth({}, 3_600_000, Date.now());
    const refresh = vi.fn().mockResolvedValue("AUTHORIZED");
    startKeepAlive({ intervalMs: 60_000, refresh, enabled: () => true });

    await vi.advanceTimersByTimeAsync(5000); // first check shortly after start: token is fresh
    expect(refresh).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(51 * 60_000); // ~10 minutes before expiry
    expect(refresh).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("starts only once per process", () => {
    const a = startKeepAlive({ enabled: () => false });
    const b = startKeepAlive({ enabled: () => false });
    expect(b).toBe(a);
  });

  it("does nothing in replay mode", async () => {
    writeAuth({}, 1000);
    const refresh = vi.fn();
    const ka = startKeepAlive({ refresh, enabled: () => false });
    expect(await ka.tick()).toBe("skipped");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("auto-login is OFF by default: a rejected refresh token only warns", async () => {
    writeAuth({}, 1000);
    const login = vi.fn().mockResolvedValue(undefined);
    const ka = startKeepAlive({ now: () => NOW, refresh: async () => "REDIRECT", login, enabled: () => true });
    expect(await ka.tick()).toBe("login_required");
    expect(login).not.toHaveBeenCalled();
  });

  it("with IDEALO_AUTO_LOGIN=browser it opens the login, at most once per 30 minutes", async () => {
    process.env.IDEALO_AUTO_LOGIN = "browser";
    writeAuth({}, 1000);
    const login = vi.fn().mockResolvedValue(undefined);
    let clock = NOW;
    const ka = startKeepAlive({ now: () => clock, refresh: async () => "REDIRECT", login, enabled: () => true });

    await ka.tick();
    expect(login).toHaveBeenCalledTimes(1);

    clock += 5 * 60_000; // still inside the cooldown
    await ka.tick();
    expect(login).toHaveBeenCalledTimes(1);

    clock += AUTO_LOGIN_COOLDOWN_MS; // cooldown over
    await ka.tick();
    expect(login).toHaveBeenCalledTimes(2);
  });

  it("a failing auto-login is logged, not thrown", async () => {
    process.env.IDEALO_AUTO_LOGIN = "browser";
    writeAuth({}, 1000);
    const ka = startKeepAlive({ now: () => NOW, refresh: async () => "REDIRECT", login: async () => { throw new Error("port busy"); }, enabled: () => true });
    await expect(ka.tick()).resolves.toBe("login_required");
  });
});

describe("summary for the health check", () => {
  it("reports times and whether a login is needed", () => {
    writeAuth();
    markLoggedIn(NOW - 1000);
    const s = sessionSummary(NOW);
    expect(s).toMatchObject({ loggedInAt: NOW - 1000, expiresAt: NOW + 3_600_000, secondsLeft: 3600, loginRequired: false, autoLogin: "off" });
    fs.rmSync(file);
    expect(sessionSummary(NOW).loginRequired).toBe(true);
  });
});
