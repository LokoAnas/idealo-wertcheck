import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: { include: ["lib/**/*.test.{ts,tsx}", "app/**/*.test.ts", "components/**/*.test.tsx", "scripts/**/*.test.ts", "extension/**/*.test.ts"], environment: "node" },
});
