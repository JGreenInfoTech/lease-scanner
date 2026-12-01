export interface ClauseChunk {
  id: string;
  pageNumber: number;
  sectionHeading: string;
  text: string;
  charCount: number;
}

export type PdfExtractionResult =
  | {
      ok: true;
      fileName: string;
      pageCount: number;
      totalChars: number;
      avgCharsPerPage: number;
      chunks: ClauseChunk[];
    }
  | {
      ok: false;
      reason: "scanned_pdf" | "empty_pdf" | "encrypted_pdf" | "parse_error";
      message: string;
      pageCount?: number;
      totalChars?: number;
      avgCharsPerPage?: number;
    };

export type RiskCategoryId =
  | "hidden_or_junk_fee"
  | "auto_renewal_trap"
  | "security_deposit_forfeiture"
  | "repair_liability_shift"
  | "early_termination_penalty"
  | "entry_without_notice"
  | "arbitration_or_waiver"
  | "excessive_late_fee"
  | "unilateral_rule_changes"
  | "guest_or_sublet_restriction"
  | "utility_or_cam_passthrough"
  | "attorney_fee_shifting"
  | "abandonment_or_property_seizure"
  | "broad_damage_or_loss_liability";

export interface RiskCategoryMeta {
  id: RiskCategoryId;
  label: string;
  shortDescription: string;
  plainEnglish: string;
  negotiationQuestion: string;
  defaultSeverity: number;
}

export type MissingProtectionId =
  | "deposit_return_timeline"
  | "entry_notice_period"
  | "landlord_repair_duty"
  | "grace_period_for_rent";

export interface MissingProtectionMeta {
  id: MissingProtectionId;
  label: string;
  description: string;
  negotiationQuestion: string;
}

export interface CategoryScore {
  id: RiskCategoryId;
  probability: number;
}

export type ConfidenceTier = "clear_red_flag" | "worth_second_look";

export interface ClauseFinding {
  chunkId: string;
  pageNumber: number;
  sectionHeading: string;
  quote: string;
  triageScore: number;
  categories: CategoryScore[];
  severity: number; // 1 to 5
  confidenceTier: ConfidenceTier;
}

export interface ScanReport {
  engineName: string;
  totalChunksScanned: number;
  flaggedCount: number;
  counts: {
    high: number; // severity 4-5
    medium: number; // severity 3
    low: number; // severity 1-2
  };
  missingProtections: MissingProtectionMeta[];
  findings: ClauseFinding[];
  lockedCount: number;
  isUnlocked: boolean;
  negotiationEmail?: string;
}
