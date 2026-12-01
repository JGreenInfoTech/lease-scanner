import type {
  CategoryScore,
  ClauseChunk,
  ClauseFinding,
  MissingProtectionId,
} from "@/lib/types";

export interface TriageResult {
  isNotableRisk: boolean;
  probability: number; // 0.0 to 1.0
}

export interface ClassificationResult {
  /** All risk categories whose probability clears the multi-label threshold */
  categories: CategoryScore[];
  /** Severity score from 1 (standard) to 5 (severe/predatory) */
  severity: number;
}

/**
 * Swappable inference interface.
 * - Phase 1: MockHeuristicEngine (dev) -> JevDecisionEngine (pre-release)
 * - Phase 2: LocalDecisionEngine + self-hosted Qwen3.8-27B (zero COGS)
 */
export interface DecisionEngine {
  readonly name: string;

  /** Stage 1 (Noul): Fast binary screen to filter out standard boilerplate */
  triage(chunk: ClauseChunk): Promise<TriageResult>;

  /** Stage 2 (Choice + Score): Multi-label risk classification & severity rating */
  classify(chunk: ClauseChunk): Promise<ClassificationResult>;

  /** Document-level presence check to detect genuinely missing standard protections */
  findMissingProtections(chunks: ClauseChunk[]): Promise<MissingProtectionId[]>;

  /** Stage 4 (Paid-only): Synthesizes a tailored landlord negotiation email from flagged clauses */
  generateNegotiationEmail(findings: ClauseFinding[]): Promise<string>;
}
