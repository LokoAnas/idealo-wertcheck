// Packs the extension as public/wertcheck-extension.zip, the file the website's "Get the extension" button
// downloads. Runs before `npm run dev` and `npm run build`.
//
// The server address baked in: EXT_SERVER, else the hosting platform's public address, else localhost.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const server = process.env.EXT_SERVER || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "http://localhost:3000");
const out = "dist-site";

execFileSync(process.execPath, [path.join(here, "build.mjs")], {
  stdio: "inherit",
  env: { ...process.env, EXT_SERVER: server, EXT_OUT: out, EXT_E2E: "0" },
});

// the files, under one folder so unzipping gives a single folder to pick in "Load unpacked"
const base = path.join(here, out);
const files = {};
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else files[`wertcheck-extension/${path.relative(base, full).split(path.sep).join("/")}`] = new Uint8Array(fs.readFileSync(full));
  }
};
walk(base);

const target = path.join(root, "public", "wertcheck-extension.zip");
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, zipSync(files, { level: 9 }));
console.log(`extension zip → public/wertcheck-extension.zip (${Object.keys(files).length} files, server ${server})`);
