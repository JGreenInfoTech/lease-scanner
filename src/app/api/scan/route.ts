import { NextResponse } from "next/server";
import type { ClauseChunk, ClauseFinding, ScanReport } from "@/lib/types";
import { getDecisionEngine } from "@/lib/engine";
import { MISSING_PROTECTIONS } from "@/lib/taxonomy";

const FREE_UNLOCKED_FINDINGS = 2;
const TRIAGE_THRESHOLD = 0.65;
const CLEAR_RED_FLAG_THRESHOLD = 0.85;

interface ScanRequestBody {
  chunks?: ClauseChunk[];
  unlockToken?: string;
}

/**
 * Verifies whether the request has a valid paid unlock token.
 * In V1 dev mode, "dev-unlock" unlocks the full report locally.
 * Replace with Stripe Checkout session verification (stripe.checkout.sessions.retrieve) before launch.
 */
async function verifyUnlockToken(token?: string): Promise<boolean> {
  if (!token) return false;
  if (process.env.NODE_ENV !== "production" && token === "dev-unlock") {
    return true;
  }
  // TODO: Verify Stripe Checkout session_id or Lemon Squeezy license/order token here
  return false;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ScanRequestBody;
    const chunks = body.chunks;

    if (!Array.isArray(chunks) || chunks.length === 0) {
      return NextResponse.json(
        { error: "No extracted clauses provided." },
        { status: 400 }
      );
    }

    if (chunks.length > 500) {
      return NextResponse.json(
        { error: "Document exceeds the 500-clause limit for V1." },
        { status: 413 }
      );
    }

    const engine = getDecisionEngine();
    const isUnlocked = await verifyUnlockToken(body.unlockToken);

    // Stage 1 + Stage 2: Triage and multi-label classification (processed in memory, never stored)
    const findings: ClauseFinding[] = [];

    for (const chunk of chunks) {
      const triage = await engine.triage(chunk);
      if (!triage.isNotableRisk || triage.probability < TRIAGE_THRESHOLD) {
        continue;
      }

      const classified = await engine.classify(chunk);
      if (classified.categories.length === 0) {
        continue;
      }

      const topProbability = classified.categories[0].probability;
      const confidenceTier =
        topProbability >= CLEAR_RED_FLAG_THRESHOLD
          ? "clear_red_flag"
          : "worth_second_look";

      findings.push({
        chunkId: chunk.id,
        pageNumber: chunk.pageNumber,
        sectionHeading: chunk.sectionHeading,
        quote: chunk.text,
        triageScore: triage.probability,
        categories: classified.categories,
        severity: classified.severity,
        confidenceTier,
      });
    }

    // Sort highest severity first, then highest confidence
    findings.sort((a, b) => {
      if (b.severity !== a.severity) return b.severity - a.severity;
      return (b.categories[0]?.probability ?? 0) - (a.categories[0]?.probability ?? 0);
    });

    // Document-level missing-protection check
    const missingIds = await engine.findMissingProtections(chunks);
    const missingProtections = missingIds.map((id) => MISSING_PROTECTIONS[id]);

    const counts = {
      high: findings.filter((f) => f.severity >= 4).length,
      medium: findings.filter((f) => f.severity === 3).length,
      low: findings.filter((f) => f.severity <= 2).length,
    };

    // Zero-storage paywall: never send locked findings to the client on free scans
    const visibleFindings = isUnlocked
      ? findings
      : findings.slice(0, FREE_UNLOCKED_FINDINGS);
    const lockedCount = Math.max(0, findings.length - visibleFindings.length);

    // Stage 4: Paid-only negotiation email synthesis
    const negotiationEmail =
      isUnlocked && findings.length > 0
        ? await engine.generateNegotiationEmail(findings)
        : undefined;

    const report: ScanReport = {
      engineName: engine.name,
      totalChunksScanned: chunks.length,
      flaggedCount: findings.length,
      counts,
      missingProtections,
      findings: visibleFindings,
      lockedCount,
      isUnlocked,
      negotiationEmail,
    };

    return NextResponse.json(report);
  } catch (err) {
    console.error("Scan error:", err);
    return NextResponse.json(
      { error: "Failed to scan lease clauses." },
      { status: 500 }
    );
  }
}
