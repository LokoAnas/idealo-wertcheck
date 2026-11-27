// Runs the SPEC §13 example through the engine and prints the result.
//   npm run example            real extraction (needs GEMINI_API_KEY and models from npm run llm:models) + idealo per IDEALO_MODE
//   npm run example -- --offline   skips the LLM: uses the known item list, search + picker degrade
import { runAnalysis, priceAndCalculate } from "../lib/analyze";
import { EXAMPLE_ITEMS, EXAMPLE_LEASE, EXAMPLE_TEXT } from "../lib/example";
import { mergeDuplicates } from "../lib/llm/client";
import type { PriceEvent } from "../lib/events";
import type { AnalysisResult } from "../lib/types";

const offline = process.argv.includes("--offline");
const eur = (n: number | undefined) => (n === undefined ? "—" : `€${Math.round(n).toLocaleString("en")}`);

function emit(e: PriceEvent) {
  if (e.type === "item_priced") console.log(`  ✓ ${e.itemId}  ${eur(e.price.newPriceEach)}  [${e.price.status}] ${e.price.queryUsed}`);
  else if (e.type === "item_failed") console.log(`  ✗ ${e.itemId}  ${e.error}`);
  else if (e.type === "degraded") console.log(`  ! idealo degraded: ${e.reason}`);
  else if (e.type === "budget_warning") console.log(`  ! idealo budget ${e.used}/${e.budget}`);
}

async function main() {
  console.log(offline ? "Offline run (no LLM)\n" : "Live run\n");
  let r: AnalysisResult;
  if (offline) {
    const { items } = await mergeDuplicates(EXAMPLE_ITEMS);
    r = await priceAndCalculate({ lease: EXAMPLE_LEASE, items, emit });
  } else {
    r = await runAnalysis({ text: EXAMPLE_TEXT, emit });
  }

  console.log("\nItems");
  for (const it of r.items) {
    const p = r.prices.find((x) => x.itemId === it.id);
    console.log(`  ${it.id}  ${it.label.padEnd(36)} ${it.included ? eur(p?.newPriceEach).padStart(7) : "  n/a  "}  ${p?.status ?? "not counted"}`);
  }
  console.log(`\nAll new:       value ${eur(r.scenarios.allNew.itemsValue)}  → fair max ${r.scenarios.allNew.fairMonthlyMax.toFixed(2)} €/month`);
  console.log(`Best estimate: value ${eur(r.scenarios.bestEstimate.itemsValue)}  → fair max ${r.scenarios.bestEstimate.fairMonthlyMax.toFixed(2)} €/month`);
  console.log(`Charged ${eur(r.charged)}  ratio ${r.ratioAllNew?.toFixed(1) ?? "—"}×  verdict ${r.verdict}`);
  console.log(`Over by ${eur(r.overpaymentMonthlyAllNew)}/month, ${eur(r.overpaymentYearlyAllNew)}/year  (idealo mode: ${r.idealoMode})`);
  if (r.warnings.length) console.log("\nWarnings:\n  " + r.warnings.join("\n  "));
}

main().catch((err) => {
  console.error(err instanceof Error ? `${err.name}: ${err.message}` : err);
  process.exit(1);
});
