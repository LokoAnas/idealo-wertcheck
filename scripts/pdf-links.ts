// Lists the clickable links in a PDF. Use it to check a printed report:
//   1. On the result page choose Print report → Save as PDF
//   2. npm run pdf:links -- path/to/report.pdf
import fs from "node:fs";
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib";

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: npm run pdf:links -- <file.pdf>");
    process.exit(1);
  }
  const doc = await PDFDocument.load(fs.readFileSync(file));
  const byUri = new Map<string, number>();
  let total = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const a = annots.lookup(i, PDFDict);
      if (a.get(PDFName.of("Subtype")) !== PDFName.of("Link")) continue;
      const uri = a.lookupMaybe(PDFName.of("A"), PDFDict)?.get(PDFName.of("URI"));
      const text = uri && "decodeText" in uri ? (uri as unknown as { decodeText(): string }).decodeText() : undefined;
      if (!text) continue;
      total++;
      byUri.set(text, (byUri.get(text) ?? 0) + 1);
    }
  }
  console.log(`${doc.getPageCount()} pages, ${total} clickable links, ${byUri.size} distinct targets`);
  for (const [uri, n] of byUri) console.log(`  ${String(n).padStart(2)}×  ${uri}`);
  if (total === 0) process.exitCode = 2;
}
void PDFArray; // (kept for type parity with pdf-lib's annotation arrays)
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
