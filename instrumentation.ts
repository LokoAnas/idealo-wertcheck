// Startup health summary (SPEC §4.3). No network calls here: the full check,
// including listing idealo tools, runs at GET /api/health.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getEnv } = await import("./lib/env");
  const { readTokenState } = await import("./lib/idealo/authProvider");
  const { getUsage } = await import("./lib/idealo/usage");

  const { startKeepAlive } = await import("./lib/idealo/session");

  // Hosted: the idealo login can't be done in a browser on the server, so a session made on a laptop is passed in
  // as base64 (IDEALO_AUTH_JSON_B64) and written once to the persistent volume (IDEALO_AUTH_FILE). Never overwritten.
  const { seedAuthFromEnv } = await import("./lib/idealo/seed");
  seedAuthFromEnv();

  const env = getEnv();
  const token = readTokenState();
  const usage = getUsage();
  console.log(
    [
      "[wertcheck] startup",
      `gemini key: ${env.GEMINI_API_KEY ? "present" : "MISSING"}`,
      `models: ${env.MODEL_VISION && env.MODEL_FAST ? "set" : "NOT SET (npm run llm:models)"}`,
      `idealo mode: ${env.IDEALO_MODE}`,
      `idealo token: ${token.tokenPresent ? "present" : "missing (npm run idealo:login)"}`,
      `idealo calls today: ${usage.used}/${usage.budget}`,
    ].join(" | "),
  );
  // keep the idealo session alive: refresh the token ahead of expiry (lib/idealo/session.ts)
  if (env.IDEALO_MODE !== "replay") startKeepAlive();
}
