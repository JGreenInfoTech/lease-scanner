import { NextResponse } from "next/server";
import type { ClauseChunk, ClauseFinding, ScanReport } from "@/lib/types";
import { getDecisionEngine } from "@/lib/engine";
import { MISSING_PROTECTIONS } from "@/lib/taxonomy";

// Allow up to 60s on Vercel serverless functions for long multi-page leases
export const maxDuration = 60;

const FREE_UNLOCKED_FINDINGS = 2;
const TRIAGE_THRESHOLD = 0.65;
const CLEAR_RED_FLAG_THRESHOLD = 0.85;
const MAX_CONCURRENCY = 8;
const MAX_CHUNKS_PER_SCAN = 250;
const MAX_CHARS_PER_CHUNK = 2500;
const PAYWALL_ENABLED = process.env.ENABLE_PAYWALL === "true";

// Lightweight per-instance sliding-window rate limiter (12 scans per IP per 15 min)
const RATE_LIMIT_MAX = 12;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const rateLimitMap = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateLimitMap.get(ip) ?? []).filter((t) => t > windowStart);

  if (timestamps.length >= RATE_LIMIT_MAX) {
    rateLimitMap.set(ip, timestamps);
    return true;
  }

  timestamps.push(now);
  rateLimitMap.set(ip, timestamps);

  // Prevent unbounded map growth across long-lived warm instances
  if (rateLimitMap.size > 2000) {
    for (const [key, times] of rateLimitMap.entries()) {
      if (times.every((t) => t <= windowStart)) {
        rateLimitMap.delete(key);
      }
    }
  }

  return false;
}

interface ScanRequestBody {
  chunks?: ClauseChunk[];
  unlockToken?: string;
}

/**
 * Runs an async worker over items with bounded concurrency so multi-page leases
 * scan in a few seconds without overwhelming the upstream API.
 */
async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runWorker()
  );
  await Promise.all(workers);
  return results;
}

/**
 * Verifies whether the request has a valid paid unlock token.
 * In V1 dev mode, "dev-unlock" unlocks the full report locally.
 * Replace with Stripe Checkout session verification (stripe.checkout.sessions.retrieve) before launch.
 */
async function verifyUnlockToken(token?: string): Promise<boolean> {
  if (!PAYWALL_ENABLED) return true;
  if (!token) return false;
  if (process.env.NODE_ENV !== "production" && token === "dev-unlock") {
    return true;
  }
  // TODO: Verify Stripe Checkout session_id or Lemon Squeezy license/order token here
  return false;
}

export async function POST(request: Request) {
  try {
    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp =
      forwardedFor?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    if (process.env.NODE_ENV === "production" && isRateLimited(clientIp)) {
      return NextResponse.json(
        {
          error:
            "Too many scans from your network in a short time. Please wait a few minutes and try again.",
        },
        { status: 429 }
      );
    }

    const body = (await request.json()) as ScanRequestBody;
    const rawChunks = body.chunks;

    if (!Array.isArray(rawChunks) || rawChunks.length === 0) {
      return NextResponse.json(
        { error: "No extracted clauses provided." },
        { status: 400 }
      );
    }

    if (rawChunks.length > MAX_CHUNKS_PER_SCAN) {
      return NextResponse.json(
        {
          error: `Document exceeds the ${MAX_CHUNKS_PER_SCAN}-clause limit for V1.`,
        },
        { status: 413 }
      );
    }

    // Clamp individual clause lengths to prevent oversized-payload abuse
    const chunks: ClauseChunk[] = rawChunks.map((c) => ({
      ...c,
      sectionHeading: String(c.sectionHeading ?? "").slice(0, 120),
      text: String(c.text ?? "").slice(0, MAX_CHARS_PER_CHUNK),
    }));

    const engine = getDecisionEngine();
    const isUnlocked = await verifyUnlockToken(body.unlockToken);

    // Stage 1: Concurrent fast triage (`noul`)
    const triageResults = await mapWithConcurrency(
      chunks,
      MAX_CONCURRENCY,
      async (chunk) => ({
        chunk,
        triage: await engine.triage(chunk),
      })
    );

    const flaggedForStage2 = triageResults.filter(
      ({ triage }) =>
        triage.isNotableRisk && triage.probability >= TRIAGE_THRESHOLD
    );

    // Stage 2: Concurrent multi-label classification + severity (`choice` + `score`)
    const stage2Results = await mapWithConcurrency(
      flaggedForStage2,
      MAX_CONCURRENCY,
      async ({ chunk, triage }) => {
        const classified = await engine.classify(chunk);
        return { chunk, triage, classified };
      }
    );

    const findings: ClauseFinding[] = [];
    for (const { chunk, triage, classified } of stage2Results) {
      if (classified.categories.length === 0) continue;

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
      return (
        (b.categories[0]?.probability ?? 0) -
        (a.categories[0]?.probability ?? 0)
      );
    });

    console.info(
      `[scan] engine="${engine.name}" chunks=${chunks.length} triagePassed=${flaggedForStage2.length} flagged=${findings.length}`
    );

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
    const message =
      err instanceof Error ? err.message : "Failed to scan lease clauses.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
