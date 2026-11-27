import type { StatusState } from "@/components/types";
import type { HealthResponse } from "@/app/api/health/route";
import type { Key } from "../i18n/en";
import type { Params } from "../i18n";

export type StatusView = {
  state: StatusState;
  /** language key for the badge text; omit to use the state's default */
  labelKey?: Key;
  titleKey?: Key;
  titleParams?: Params;
  /** English text from the server, translated by the caller */
  titleText?: string;
};

/** Map /api/health to the StatusBadge (SPEC §4.3). Design wording wins where the design has it. */
export function statusFromHealth(h: HealthResponse | undefined): StatusView {
  if (!h) return { state: "offline", labelKey: "status.checking" };
  // The AI can't run without a key and models. That outranks "live", "saved prices" and the
  // budget warning, but not a broken idealo connection, which is shown first.
  const aiMissing = !h.llm.keyPresent || !h.llm.modelsConfigured;
  if (aiMissing && h.status !== "not_connected") {
    return {
      state: "noai",
      labelKey: h.llm.keyPresent ? "status.noModels" : "status.noAi",
      titleKey: h.llm.keyPresent ? "status.title.noModels" : "status.title.noAi",
    };
  }
  switch (h.status) {
    case "live":
      return { state: "live" };
    case "live_budget_warning":
      return { state: "warn", titleKey: "status.title.warn", titleParams: { used: h.idealo.usage.used, budget: h.idealo.usage.budget } };
    case "replay":
      return { state: "replay", titleKey: "status.title.replay" };
    default:
      return {
        state: "offline",
        labelKey: !h.idealo.tokenPresent ? "status.notConnected" : h.idealo.session?.loginRequired ? "status.loginNeeded" : "status.offline",
        titleText: h.idealo.error ?? "Run npm run idealo:login",
      };
  }
}
