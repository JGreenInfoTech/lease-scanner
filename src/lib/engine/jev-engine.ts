import type {
  ClauseChunk,
  ClauseFinding,
  MissingProtectionId,
} from "@/lib/types";
import type {
  ClassificationResult,
  DecisionEngine,
  TriageResult,
} from "@/lib/engine/types";
import { MockHeuristicEngine } from "@/lib/engine/mock-engine";

/**
 * Phase 1 Jev API adapter skeleton (and template for Phase 2 local decision model + Qwen3.8-27B).
 * Set JEV_API_URL and JEV_API_KEY in .env.local and implement the fetch payloads below
 * when ready to switch off MockHeuristicEngine.
 */
export class JevDecisionEngine implements DecisionEngine {
  readonly name = "Jev Decision Engine";
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly fallback = new MockHeuristicEngine();

  constructor(apiUrl: string, apiKey: string) {
    this.apiUrl = apiUrl;
    this.apiKey = apiKey;
  }

  async triage(chunk: ClauseChunk): Promise<TriageResult> {
    // TODO: Wire to your Jev Noul endpoint using this.apiUrl and this.apiKey
    void this.apiUrl;
    void this.apiKey;
    return this.fallback.triage(chunk);
  }

  async classify(chunk: ClauseChunk): Promise<ClassificationResult> {
    // TODO: Wire to your Jev Choice + Score endpoint with multi-label probability thresholding
    return this.fallback.classify(chunk);
  }

  async findMissingProtections(chunks: ClauseChunk[]): Promise<MissingProtectionId[]> {
    return this.fallback.findMissingProtections(chunks);
  }

  async generateNegotiationEmail(findings: ClauseFinding[]): Promise<string> {
    // TODO: Wire to local Qwen3.8-27B or cheap LLM API for paid-only synthesis
    return this.fallback.generateNegotiationEmail(findings);
  }
}
