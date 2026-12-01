import type {
  CategoryScore,
  ClauseChunk,
  ClauseFinding,
  MissingProtectionId,
  RiskCategoryId,
} from "@/lib/types";
import type {
  ClassificationResult,
  DecisionEngine,
  TriageResult,
} from "@/lib/engine/types";
import { RISK_CATEGORIES } from "@/lib/taxonomy";
import { MockHeuristicEngine } from "@/lib/engine/mock-engine";

const TRIAGE_THRESHOLD = 0.65;
const MULTI_LABEL_THRESHOLD = 0.35;

interface SystemOneNoulAnswer {
  type: "noul";
  noul: number;
}

interface SystemOneChoiceAnswer {
  type: "choice";
  choice: string;
  confidence?: number;
  probabilities?: Record<string, number>;
}

interface SystemOneScoreAnswer {
  type: "score";
  score: number;
  confidence?: number;
  probabilities?: Record<string, number>;
}

interface SystemOneResponse {
  model?: string;
  answers?: Record<
    string,
    SystemOneNoulAnswer | SystemOneChoiceAnswer | SystemOneScoreAnswer
  >;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
}

const CHOICE_CRITERIA: Record<string, string> = {
  ...Object.fromEntries(
    (Object.keys(RISK_CATEGORIES) as RiskCategoryId[]).map((id) => [
      id,
      `${RISK_CATEGORIES[id].label}: ${RISK_CATEGORIES[id].shortDescription}`,
    ])
  ),
  none: "Standard lease boilerplate with no unusual financial or legal risk to the tenant.",
};

const SEVERITY_LEVELS = [
  "Standard boilerplate",
  "Slightly unfavorable",
  "Worth clarifying before signing",
  "High financial or legal risk",
  "Major red flag or potential dealbreaker",
];

/**
 * Phase 1 TypeSafe AI System One (Jev) adapter.
 * Uses `noul` for Stage 1 fast triage and combined `choice` + `score` for Stage 2 classification.
 */
export class JevDecisionEngine implements DecisionEngine {
  readonly name: string;
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly helper = new MockHeuristicEngine();

  constructor(apiUrl: string, apiKey: string, model = "jev-latest") {
    this.apiUrl = apiUrl;
    this.apiKey = apiKey;
    this.model = model || "jev-latest";
    this.name = `Jev (${this.model})`;
  }

  private formatState(chunk: ClauseChunk): string {
    return `Document Type: Residential Lease\nSection: ${chunk.sectionHeading}\nPage: ${chunk.pageNumber}\nClause:\n${chunk.text}`;
  }

  private async callSystemOne(
    state: string,
    questions: Record<string, unknown>
  ): Promise<SystemOneResponse> {
    const payload = {
      model: this.model,
      state,
      questions,
    };

    const res = await fetch(this.apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      throw new Error(
        `Jev API returned ${res.status}${errorText ? `: ${errorText.slice(0, 200)}` : ""}`
      );
    }

    return (await res.json()) as SystemOneResponse;
  }

  async triage(chunk: ClauseChunk): Promise<TriageResult> {
    const data = await this.callSystemOne(this.formatState(chunk), {
      is_notable_risk: {
        type: "noul",
        instructions:
          "Does this residential lease clause impose an unusual or non-refundable fee, steep penalty, automatic renewal, repair liability shift onto the tenant, entry without notice, unilateral rule changes, or waiver of standard tenant rights?",
      },
    });

    const answer = data.answers?.is_notable_risk as
      | SystemOneNoulAnswer
      | undefined;
    const probability =
      typeof answer?.noul === "number" ? Number(answer.noul.toFixed(3)) : 0;

    return {
      isNotableRisk: probability >= TRIAGE_THRESHOLD,
      probability,
    };
  }

  async classify(chunk: ClauseChunk): Promise<ClassificationResult> {
    const data = await this.callSystemOne(this.formatState(chunk), {
      risk_category: {
        type: "choice",
        instructions:
          "Which category best describes the financial or legal risk to the tenant in this residential lease clause?",
        criteria: CHOICE_CRITERIA,
      },
      severity: {
        type: "score",
        instructions:
          "Rate the financial or legal risk of this residential lease clause to the tenant.",
        criteria: SEVERITY_LEVELS,
      },
    });

    const choiceAnswer = data.answers?.risk_category as
      | SystemOneChoiceAnswer
      | undefined;
    const scoreAnswer = data.answers?.severity as
      | SystemOneScoreAnswer
      | undefined;

    const validCategoryIds = new Set<string>(Object.keys(RISK_CATEGORIES));
    const categories: CategoryScore[] = [];

    if (choiceAnswer?.probabilities) {
      for (const [key, prob] of Object.entries(choiceAnswer.probabilities)) {
        if (validCategoryIds.has(key) && prob >= MULTI_LABEL_THRESHOLD) {
          categories.push({
            id: key as RiskCategoryId,
            probability: Number(prob.toFixed(2)),
          });
        }
      }
      categories.sort((a, b) => b.probability - a.probability);
    }

    // Fallback to winning choice if it isn't "none" and probabilities were spread across compound risks
    if (
      categories.length === 0 &&
      choiceAnswer?.choice &&
      validCategoryIds.has(choiceAnswer.choice)
    ) {
      const winnerProb =
        choiceAnswer.probabilities?.[choiceAnswer.choice] ??
        choiceAnswer.confidence ??
        0.5;
      if (winnerProb >= 0.25) {
        categories.push({
          id: choiceAnswer.choice as RiskCategoryId,
          probability: Number(winnerProb.toFixed(2)),
        });
      }
    }

    // System One `score` is 0-indexed across the 5 levels (0.0 -> 4.0); map to 1..5
    const rawScore = typeof scoreAnswer?.score === "number" ? scoreAnswer.score : 2;
    const severity = Math.min(5, Math.max(1, Math.round(rawScore) + 1));

    return { categories, severity };
  }

  async findMissingProtections(
    chunks: ClauseChunk[]
  ): Promise<MissingProtectionId[]> {
    return this.helper.findMissingProtections(chunks);
  }

  async generateNegotiationEmail(findings: ClauseFinding[]): Promise<string> {
    // Phase 2: swap to local Qwen3.8-27B or cheap LLM API for paid-only synthesis
    return this.helper.generateNegotiationEmail(findings);
  }
}
