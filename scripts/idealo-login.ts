// One-time (or manual re-) OAuth login for the idealo MCP (SPEC §7.2).
// Run: npm run idealo:login
// The app keeps the session alive afterwards (lib/idealo/session.ts), so this is rarely needed.
import open from "open";
import { getEnv } from "../lib/env";
import { runLogin } from "../lib/idealo/login";

runLogin({
  onUrl: async (url) => {
    console.log("Opening your browser to sign in to idealo…");
    console.log(`If it doesn't open, visit:\n${url.toString()}\n`);
    await open(url.toString());
  },
  onWaiting: () => console.log("Waiting for you to approve access in the browser…"),
}).then(
  (r) => {
    console.log(r.alreadyAuthorized ? "Already authorized." : "");
    console.log(`idealo connected (${r.tools.length} tools: ${r.tools.join(", ")})`);
    process.exit(0);
  },
  (err) => {
    console.error("idealo login failed:", err instanceof Error ? err.message : err);
    if ((err as NodeJS.ErrnoException)?.code === "EADDRINUSE") {
      console.error(`Port ${getEnv().IDEALO_OAUTH_CALLBACK_PORT} is busy. Set IDEALO_OAUTH_CALLBACK_PORT in .env.local.`);
    }
    process.exit(1);
  },
);
