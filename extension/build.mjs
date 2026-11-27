// Builds the extension into extension/dist (EXTENSION_SPEC §3).
//   npm run ext:build   once
//   npm run ext:watch   rebuild on every change
import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const e2e = process.env.EXT_E2E === "1"; // test build: also runs on the local stand-in listing page
// Where the extension talks to. Local by default; the download on the hosted site is built with EXT_SERVER set
// to that site (extension/package.mjs), so a visitor's extension reaches the same server they downloaded it from.
const server = (process.env.EXT_SERVER || "http://localhost:3000").replace(/\/+$/, "");
const dist = path.join(here, process.env.EXT_OUT || (e2e ? "dist-e2e" : "dist"));
const watch = process.argv.includes("--watch");

// Fresh output folder (these paths are literal, inside this project).
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const copyStatic = () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(here, "manifest.json"), "utf8"));
  manifest.host_permissions = manifest.host_permissions.map((h) => (h === "http://localhost:3000/*" ? `${server}/*` : h));
  if (e2e) {
    manifest.name += " [e2e]";
    manifest.content_scripts[0].matches.push("http://localhost:3000/api/spike/listing*");
    manifest.web_accessible_resources[0].matches.push(`${server}/*`);
    manifest.host_permissions.push("https://cdn.idealo.com/*"); // the stand-in page uses idealo product photos
  }
  fs.writeFileSync(path.join(dist, "manifest.json"), JSON.stringify(manifest, null, 2));
  fs.copyFileSync(path.join(here, "panel.html"), path.join(dist, "panel.html"));
  fs.cpSync(path.join(here, "icons"), path.join(dist, "icons"), { recursive: true });
};

const common = { bundle: true, sourcemap: false, target: "chrome120", logLevel: "info", loader: { ".css": "text" }, define: { __SERVER__: JSON.stringify(server), __E2E__: String(e2e), __FORCE_DRAWER__: String(e2e && process.env.EXT_NO_SIDEPANEL === "1") } };

const options = [
  { ...common, entryPoints: [path.join(here, "src/content.ts")], outfile: path.join(dist, "content.js"), format: "iife" },
  { ...common, entryPoints: [path.join(here, "src/background.ts")], outfile: path.join(dist, "background.js"), format: "esm" },
  { ...common, entryPoints: [path.join(here, "src/panel.ts")], outfile: path.join(dist, "panel.js"), format: "iife" },
  // panel.css is real CSS (not text): tokens + the design's component styles
  { bundle: true, logLevel: "info", entryPoints: [path.join(here, "panel.css")], outfile: path.join(dist, "panel.css") },
];

copyStatic();
if (watch) {
  const ctxs = await Promise.all(options.map((o) => esbuild.context(o)));
  await Promise.all(ctxs.map((c) => c.watch()));
  console.log("watching extension sources… (reload the extension in brave://extensions after a rebuild)");
} else {
  await Promise.all(options.map((o) => esbuild.build(o)));
  console.log(`extension built → ${path.relative(path.dirname(here), dist)}`);
}
