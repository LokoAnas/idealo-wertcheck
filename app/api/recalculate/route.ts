import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { assembleAnalysis } from "@/lib/calc/analysis";
import { AnalysisResultSchema, type AnalysisResult, type Eligibility } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// SPEC §8: pure calculation, no LLM and no idealo. Used when the user edits a price, age,
// quantity or the surcharge on the report. Edited values carry their own markers:
// ItemPrice.status "manual", Item.ageSource "user_entered", LeaseFacts.surchargeSource "user_entered".
export async function POST(req: Request) {
  const parsed = await readJson(req, AnalysisResultSchema);
  if (!parsed.ok) return parsed.res;
  const r = parsed.data;

  const result: AnalysisResult = assembleAnalysis({
    sessionId: r.sessionId,
    lease: r.lease,
    items: r.items,
    prices: r.prices,
    eligibility: r.eligibility as Eligibility,
    idealoMode: r.idealoMode,
    warnings: r.warnings,
  });
  return NextResponse.json(result);
}
