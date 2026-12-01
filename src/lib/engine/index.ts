import type { DecisionEngine } from "@/lib/engine/types";
import { MockHeuristicEngine } from "@/lib/engine/mock-engine";
import { JevDecisionEngine } from "@/lib/engine/jev-engine";

export function getDecisionEngine(): DecisionEngine {
  const apiUrl = process.env.JEV_API_URL;
  const apiKey = process.env.JEV_API_KEY;
  const model = process.env.JEV_MODEL;

  if (apiUrl && apiKey) {
    return new JevDecisionEngine(apiUrl, apiKey, model);
  }

  return new MockHeuristicEngine();
}
