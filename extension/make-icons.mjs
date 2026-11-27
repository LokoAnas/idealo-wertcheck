// Generates the toolbar icons: the yellow tape-measure tick on slate (EXTENSION_SPEC §4.7).
// Run once (node extension/make-icons.mjs); the PNGs are committed.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "icons");
fs.mkdirSync(out, { recursive: true });

// 128 grid: slate tile, yellow tick with an ink-lined outline, a short second tick like on a tape.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="24" fill="#1D2733"/>
  <rect x="38" y="22" width="34" height="84" rx="5" fill="#F5C400" stroke="#F3F4F1" stroke-width="4"/>
  <rect x="86" y="62" width="14" height="44" rx="2" fill="#F3F4F1"/>
</svg>`;

for (const size of [16, 32, 48, 128]) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(out, `${size}.png`));
}
console.log("icons written");
