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

interface RulePattern {
  category: RiskCategoryId;
  patterns: RegExp[];
  baseProbability: number;
  severityBoost?: number;
}

const HEURISTIC_RULES: RulePattern[] = [
  {
    category: "hidden_or_junk_fee",
    patterns: [
      /non-?refundable\s+(admin|administrative|move-?in|application|amenity|processing)\s+fee/i,
      /mandatory\s+\$?\d+.*(package|trash|technology|amenity)\s+fee/i,
      /administrative\s+fee\s+of\s+\$/i,
      /deemed\s+additional\s+rent/i,
    ],
    baseProbability: 0.91,
  },
  {
    category: "auto_renewal_trap",
    patterns: [
      /automatically\s+renew/i,
      /auto-?renew/i,
      /(60|90|120)\s*(\(\d+\))?\s*days?\s+prior\s+written\s+notice/i,
      /written\s+notice.*(60|90)\s+days?\s+prior/i,
    ],
    baseProbability: 0.92,
  },
  {
    category: "security_deposit_forfeiture",
    patterns: [
      /automatically\s+deducted\s+from\s+(the\s+)?security\s+deposit/i,
      /mandatory.*cleaning.*security\s+deposit/i,
      /forfeit(ure)?\s+of\s+(the\s+)?security\s+deposit/i,
      /regardless\s+of\s+(unit\s+)?condition/i,
    ],
    baseProbability: 0.89,
  },
  {
    category: "repair_liability_shift",
    patterns: [
      /waives?\s+all\s+rights?\s+to\s+withhold\s+rent/i,
      /deduct\s+repair\s+costs/i,
      /tenant\s+agrees\s+to\s+pay\s+the\s+first\s+\$\d+.*repair/i,
      /accepts?\s+the\s+premises\s+["']?as-?is["']?/i,
      /tenant.*responsible\s+for\s+(all\s+)?(hvac|plumbing|appliance|structural)\s+repairs/i,
    ],
    baseProbability: 0.93,
    severityBoost: 1,
  },
  {
    category: "early_termination_penalty",
    patterns: [
      /entire\s+remaining\s+balance\s+of\s+rent/i,
      /immediately\s+become\s+due\s+and\s+payable/i,
      /liquidated\s+damages/i,
      /early\s+termination\s+fee/i,
      /accelerate\s+(all\s+)?remaining\s+rent/i,
    ],
    baseProbability: 0.9,
  },
  {
    category: "entry_without_notice",
    patterns: [
      /enter\s+(the\s+)?premises\s+at\s+any\s+time\s+without\s+(prior\s+)?notice/i,
      /without\s+prior\s+notice\s+to\s+inspect/i,
      /right\s+to\s+enter\s+at\s+any\s+time/i,
    ],
    baseProbability: 0.94,
  },
  {
    category: "arbitration_or_waiver",
    patterns: [
      /waives?\s+(any\s+)?right\s+to\s+a?\s*jury\s+trial/i,
      /class\s+action\s+waiver|waives?.*class\s+action/i,
      /binding\s+arbitration/i,
      /hold\s+landlord\s+harmless\s+from.*negligence/i,
    ],
    baseProbability: 0.88,
  },
  {
    category: "excessive_late_fee",
    patterns: [
      /late\s+fee\s+of\s+\$(1\d\d|[2-9]\d\d)/i,
      /\$\d+(\.\d+)?\s+per\s+day\s+for\s+each\s+additional\s+day/i,
      /immediate\s+late\s+fee/i,
    ],
    baseProbability: 0.87,
  },
  {
    category: "unilateral_rule_changes",
    patterns: [
      /modify\s+(community\s+|building\s+|house\s+)?rules.*at\s+any\s+time/i,
      /change\s+(the\s+)?rules\s+and\s+fee\s+schedules/i,
      /sole\s+discretion\s+to\s+modify/i,
    ],
    baseProbability: 0.82,
  },
  {
    category: "guest_or_sublet_restriction",
    patterns: [
      /guests?\s+(staying\s+)?more\s+than\s+[1-7]\s+days/i,
      /subletting\s+is\s+strictly\s+prohibited/i,
      /unauthorized\s+occupant\s+fee/i,
    ],
    baseProbability: 0.76,
  },
  {
    category: "utility_or_cam_passthrough",
    patterns: [
      /ratio\s+utility\s+billing|rubs/i,
      /common\s+area\s+maintenance/i,
      /pro-?rata\s+share\s+of\s+(building\s+)?utilities/i,
    ],
    baseProbability: 0.79,
  },
  {
    category: "attorney_fee_shifting",
    patterns: [
      /pay\s+all\s+of\s+landlord['’]?s.*attorney['’]?s?\s+fees/i,
      /attorney['’]?s?\s+fees\s+and\s+collection\s+costs/i,
    ],
    baseProbability: 0.86,
  },
];

const PRESENCE_CHECKS: Record<MissingProtectionId, RegExp[]> = {
  deposit_return_timeline: [
    /security\s+deposit.*returned\s+within\s+\d+\s+days/i,
    /within\s+\d+\s+days\s+(after|of)\s+(move-?out|termination|vacating)/i,
    /itemized\s+statement\s+of\s+deductions/i,
  ],
  entry_notice_period: [
    /(24|48)\s*(-|\s)?hours?['’]?\s+(advance\s+|prior\s+)?(written\s+)?notice/i,
    /reasonable\s+advance\s+notice\s+before\s+entering/i,
  ],
  landlord_repair_duty: [
    /landlord\s+(shall|will)\s+maintain.*(plumbing|heating|hvac|structural|habitable)/i,
    /landlord['’]?s\s+responsibility\s+to\s+repair/i,
  ],
  grace_period_for_rent: [
    /grace\s+period\s+of\s+\d+\s+days/i,
    /not\s+received\s+by\s+the\s+(3rd|4th|5th|6th)\s+day/i,
  ],
};

const MULTI_LABEL_THRESHOLD = 0.4;

/**
 * Deterministic local mock engine for V1 development and UI testing.
 * Mirrors the exact multi-label probability + severity contract of Jev / Phase 2 local model.
 */
export class MockHeuristicEngine implements DecisionEngine {
  readonly name = "Mock Heuristic Engine (V1 Dev)";

  private scoreChunk(chunk: ClauseChunk): CategoryScore[] {
    const combined = `${chunk.sectionHeading}\n${chunk.text}`;
    const scores: CategoryScore[] = [];

    for (const rule of HEURISTIC_RULES) {
      let matches = 0;
      for (const regex of rule.patterns) {
        if (regex.test(combined)) matches++;
      }

      if (matches > 0) {
        const prob = Math.min(0.98, rule.baseProbability + (matches - 1) * 0.04);
        if (prob >= MULTI_LABEL_THRESHOLD) {
          scores.push({
            id: rule.category,
            probability: Number(prob.toFixed(2)),
          });
        }
      }
    }

    return scores.sort((a, b) => b.probability - a.probability);
  }

  async triage(chunk: ClauseChunk): Promise<TriageResult> {
    const scores = this.scoreChunk(chunk);
    if (scores.length === 0) {
      return { isNotableRisk: false, probability: 0.12 };
    }
    const maxProb = scores[0].probability;
    return {
      isNotableRisk: maxProb > 0.65,
      probability: maxProb,
    };
  }

  async classify(chunk: ClauseChunk): Promise<ClassificationResult> {
    const categories = this.scoreChunk(chunk);
    if (categories.length === 0) {
      return { categories: [], severity: 1 };
    }

    const maxDefaultSeverity = Math.max(
      ...categories.map((c) => RISK_CATEGORIES[c.id].defaultSeverity)
    );

    // Compound clauses with multiple distinct traps bump severity by +1 (capped at 5)
    const compoundBoost = categories.length >= 2 ? 1 : 0;
    const severity = Math.min(5, maxDefaultSeverity + compoundBoost);

    return { categories, severity };
  }

  async findMissingProtections(chunks: ClauseChunk[]): Promise<MissingProtectionId[]> {
    const fullText = chunks.map((c) => `${c.sectionHeading} ${c.text}`).join("\n");
    const missing: MissingProtectionId[] = [];

    for (const [id, patterns] of Object.entries(PRESENCE_CHECKS) as [
      MissingProtectionId,
      RegExp[],
    ][]) {
      const found = patterns.some((regex) => regex.test(fullText));
      if (!found) {
        missing.push(id);
      }
    }

    return missing;
  }

  async generateNegotiationEmail(findings: ClauseFinding[]): Promise<string> {
    // Group findings by primary risk category so identical questions are never repeated
    const grouped = new Map<
      RiskCategoryId,
      { refs: string[]; seenKeys: Set<string> }
    >();

    for (const f of findings) {
      const primaryId = f.categories[0]?.id;
      if (!primaryId) continue;

      let entry = grouped.get(primaryId);
      if (!entry) {
        entry = { refs: [], seenKeys: new Set() };
        grouped.set(primaryId, entry);
      }

      const dedupeKey = `${f.sectionHeading}::${f.pageNumber}`;
      if (entry.seenKeys.has(dedupeKey)) continue;
      entry.seenKeys.add(dedupeKey);

      const dollarMatch = f.quote.match(/\$[\d,]+(?:\.\d{2})?/);
      const amountHint = dollarMatch ? ` (${dollarMatch[0]})` : "";
      entry.refs.push(`${f.sectionHeading} (Page ${f.pageNumber})${amountHint}`);
    }

    const formatList = (items: string[]): string => {
      if (items.length <= 1) return items[0] ?? "";
      if (items.length === 2) return `${items[0]} and ${items[1]}`;
      return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
    };

    const bulletPoints = Array.from(grouped.entries())
      .slice(0, 6)
      .map(([categoryId, { refs }], idx) => {
        const meta = RISK_CATEGORIES[categoryId];
        return `${idx + 1}. ${formatList(refs)}: ${meta.negotiationQuestion}`;
      })
      .join("\n");

    return `Subject: Quick questions before signing the lease

Hi [Landlord / Property Manager Name],

Thank you for sending over the lease agreement—I'm excited about the apartment and ready to move forward. Before I sign, I had a few quick questions and clarifications on the wording below:

${bulletPoints}

If we can clarify or adjust these items in writing, I'm happy to sign and submit the deposit right away.

Thanks so much,
[Your Name]`;
  }
}
