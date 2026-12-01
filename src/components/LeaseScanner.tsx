"use client";

import {
  useState,
  useSyncExternalStore,
  useRef,
  type DragEvent,
  type ChangeEvent,
} from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Unlock,
  Layers,
} from "lucide-react";
import type { ClauseChunk, ScanReport } from "@/lib/types";
import { extractLeaseFromPdf } from "@/lib/pdf/extract";
import { chunkLeasePages } from "@/lib/pdf/chunker";
import { RISK_CATEGORIES, SAMPLE_LEASE_TEXT } from "@/lib/taxonomy";

const SESSION_CHUNKS_KEY = "lease_scanner_chunks_v1";

interface DocumentMeta {
  fileName: string;
  pageCount: number;
  totalChars: number;
  avgCharsPerPage: number;
}

export function LeaseScanner() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    title: string;
    detail: string;
  } | null>(null);

  const [docMeta, setDocMeta] = useState<DocumentMeta | null>(null);
  const [chunks, setChunks] = useState<ClauseChunk[]>([]);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [activeTab, setActiveTab] = useState<"report" | "chunks">("report");
  const [copiedEmail, setCopiedEmail] = useState(false);

  const debugMode = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("debug") === "1",
    () => false
  );

  async function runScan(extractedChunks: ClauseChunk[], unlockToken?: string) {
    setStatusMessage(
      unlockToken ? "Verifying unlock & generating full report..." : "Scanning clauses for red flags..."
    );
    setErrorBanner(null);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chunks: extractedChunks,
          unlockToken,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to scan document.");
      }

      setReport(data as ScanReport);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected scan error.";
      setErrorBanner({
        title: "Scan failed",
        detail: message,
      });
    } finally {
      setStatusMessage(null);
    }
  }

  async function handlePdfFile(file: File) {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorBanner({
        title: "Unsupported file type",
        detail: "Please upload a .pdf residential lease (DOCX support coming soon).",
      });
      return;
    }

    setErrorBanner(null);
    setReport(null);
    setChunks([]);
    setDocMeta(null);
    setStatusMessage("Extracting text locally in your browser...");

    const result = await extractLeaseFromPdf(file);

    if (!result.ok) {
      setStatusMessage(null);
      setErrorBanner({
        title:
          result.reason === "scanned_pdf"
            ? "Scanned PDF Detected"
            : "Could Not Read PDF",
        detail: result.message,
      });
      return;
    }

    // Store extracted chunks locally in sessionStorage for zero-storage post-checkout unlock
    try {
      sessionStorage.setItem(SESSION_CHUNKS_KEY, JSON.stringify(result.chunks));
    } catch {
      // Ignore storage quota errors on huge PDFs
    }

    setDocMeta({
      fileName: result.fileName,
      pageCount: result.pageCount,
      totalChars: result.totalChars,
      avgCharsPerPage: result.avgCharsPerPage,
    });
    setChunks(result.chunks);
    setActiveTab("report");

    await runScan(result.chunks);
  }

  async function handleSampleLease() {
    setErrorBanner(null);
    setReport(null);
    const lines = SAMPLE_LEASE_TEXT.split("\n");
    const sampleChunks = chunkLeasePages([{ pageNumber: 1, lines }]);

    try {
      sessionStorage.setItem(SESSION_CHUNKS_KEY, JSON.stringify(sampleChunks));
    } catch {
      // Ignore
    }

    setDocMeta({
      fileName: "sample-residential-lease.pdf (demo)",
      pageCount: 1,
      totalChars: SAMPLE_LEASE_TEXT.length,
      avgCharsPerPage: SAMPLE_LEASE_TEXT.length,
    });
    setChunks(sampleChunks);
    setActiveTab("report");

    await runScan(sampleChunks);
  }

  async function handleSimulatedUnlock() {
    // Demonstrates the zero-storage post-checkout flow:
    // re-reads chunks from browser sessionStorage and submits with verified unlock token
    let localChunks = chunks;
    if (localChunks.length === 0) {
      try {
        const stored = sessionStorage.getItem(SESSION_CHUNKS_KEY);
        if (stored) localChunks = JSON.parse(stored) as ClauseChunk[];
      } catch {
        // Ignore
      }
    }
    if (localChunks.length === 0) return;
    await runScan(localChunks, "dev-unlock");
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handlePdfFile(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void handlePdfFile(file);
    e.target.value = "";
  }

  async function copyEmail() {
    if (!report?.negotiationEmail) return;
    await navigator.clipboard.writeText(report.negotiationEmail);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      {/* Header */}
      <header className="mb-8 text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5" />
          Zero-Storage Privacy: Text extracted in your browser, never saved to a database
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          LegitScan
        </h1>
        <p className="mt-1 text-sm font-medium uppercase tracking-wider text-indigo-600">
          Residential Lease Red-Flag Scanner
        </p>
        <p className="mx-auto mt-2 max-w-2xl text-base text-slate-600">
          Drop in a residential lease PDF to spot junk fees, auto-renewal traps,
          repair liability shifts, and missing tenant protections before you sign.
        </p>
      </header>

      {/* Upload Dropzone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/70"
            : "border-slate-300 bg-white hover:border-slate-400"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
          <Upload className="h-6 w-6" />
        </div>

        <p className="text-base font-medium text-slate-900">
          Drag and drop your residential lease PDF here
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Text-based PDFs (DocuSign, AppFolio, Buildium, Word exports)
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={Boolean(statusMessage)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            Choose PDF File
          </button>

          <button
            type="button"
            onClick={handleSampleLease}
            disabled={Boolean(statusMessage)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-amber-500" />
            Try Sample Lease
          </button>
        </div>

        {statusMessage && (
          <p className="mt-4 text-sm font-medium text-indigo-600 animate-pulse">
            {statusMessage}
          </p>
        )}
      </section>

      {/* Error / Scanned PDF Guard Alert */}
      {errorBanner && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <h2 className="text-sm font-semibold">{errorBanner.title}</h2>
            <p className="mt-1 text-sm text-amber-900">{errorBanner.detail}</p>
          </div>
        </div>
      )}

      {/* Results Area */}
      {docMeta && report && (
        <div className="mt-8 space-y-6">
          {/* Document Meta + View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {docMeta.fileName}
              </p>
              <p className="text-xs text-slate-500">
                {docMeta.pageCount} {docMeta.pageCount === 1 ? "page" : "pages"} •{" "}
                {chunks.length} clauses extracted
                {debugMode &&
                  ` • ${docMeta.avgCharsPerPage} chars/page • Engine: ${report.engineName}`}
              </p>
            </div>

            {debugMode && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setActiveTab("report")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                    activeTab === "report"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Red-Flag Report ({report.flaggedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("chunks")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                    activeTab === "chunks"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Chunk Inspector ({chunks.length})
                </button>
              </div>
            )}
          </div>

          {activeTab === "report" ? (
            <div className="space-y-6">
              {/* Summary Stat Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
                  <p className="text-xs font-medium text-rose-700">High Risk (4–5)</p>
                  <p className="mt-1 text-2xl font-bold text-rose-900">
                    {report.counts.high}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <p className="text-xs font-medium text-amber-700">Medium Risk (3)</p>
                  <p className="mt-1 text-2xl font-bold text-amber-900">
                    {report.counts.medium}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-medium text-slate-600">
                    Missing Protections
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {report.missingProtections.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-medium text-slate-600">
                    Clauses Scanned
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {report.totalChunksScanned}
                  </p>
                </div>
              </div>

              {/* Flagged Clauses */}
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-slate-900">
                  Flagged Clauses
                </h2>

                {report.findings.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center text-sm text-emerald-900">
                    No high-risk red flags were detected in the extracted clauses.
                    Check the Missing Protections section below for standard terms that
                    may be omitted.
                  </div>
                ) : (
                  report.findings.map((finding) => {
                    const isHigh = finding.severity >= 4;

                    return (
                      <article
                        key={finding.chunkId}
                        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                isHigh
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              Severity {finding.severity}/5
                            </span>

                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                finding.confidenceTier === "clear_red_flag"
                                  ? "bg-slate-900 text-white"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {finding.confidenceTier === "clear_red_flag"
                                ? "Clear Red Flag"
                                : "Worth a Second Look"}
                            </span>
                          </div>

                          <span className="text-xs font-medium text-slate-500">
                            {finding.sectionHeading} • Page {finding.pageNumber}
                          </span>
                        </div>

                        {/* Multi-label category badges */}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {finding.categories.map((cat) => (
                            <span
                              key={cat.id}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                            >
                              {RISK_CATEGORIES[cat.id].label}
                              <span className="text-slate-400">
                                {Math.round(cat.probability * 100)}%
                              </span>
                            </span>
                          ))}
                        </div>

                        {/* Exact Clause Quote */}
                        <blockquote className="mt-3 rounded-lg border-l-4 border-rose-400 bg-slate-50 px-3.5 py-2.5 text-sm italic text-slate-700">
                          &ldquo;{finding.quote}&rdquo;
                        </blockquote>

                        {/* Plain-English Meaning & Question (supports multi-label clauses) */}
                        <div className="mt-3 space-y-2 text-sm">
                          {finding.categories.map((cat, idx) => {
                            const meta = RISK_CATEGORIES[cat.id];
                            return (
                              <div
                                key={cat.id}
                                className={
                                  idx > 0
                                    ? "border-t border-slate-100 pt-2 space-y-1.5"
                                    : "space-y-1.5"
                                }
                              >
                                <p className="text-slate-800">
                                  <span className="font-semibold text-slate-900">
                                    {finding.categories.length > 1
                                      ? `${meta.label}: `
                                      : "What this means: "}
                                  </span>
                                  {meta.plainEnglish}
                                </p>
                                <p className="rounded-lg bg-indigo-50/70 px-3 py-2 text-indigo-950">
                                  <span className="font-semibold">
                                    What to ask your landlord:{" "}
                                  </span>
                                  {meta.negotiationQuestion}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </article>
                    );
                  })
                )}

                {/* Zero-Storage Paywall Card */}
                {report.lockedCount > 0 && (
                  <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-6 text-center shadow-xs">
                    <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                      <Lock className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">
                      {report.lockedCount} more{" "}
                      {report.lockedCount === 1 ? "red flag" : "red flags"} + custom
                      landlord email locked
                    </h3>
                    <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">
                      Unlock the complete clause-by-clause breakdown and a polite,
                      ready-to-send email referencing your lease&apos;s exact dollar
                      amounts and section numbers. One-time purchase—no account needed.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleSimulatedUnlock}
                        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
                      >
                        <Unlock className="h-4 w-4" />
                        Dev Mode: Simulate $15 Unlock
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">
                      Uses zero-storage sessionStorage re-submit flow (replace token
                      check with Stripe Checkout before launch)
                    </p>
                  </div>
                )}
              </div>

              {/* Tailored Negotiation Email (Paid Only) */}
              {report.isUnlocked && report.negotiationEmail && (
                <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-emerald-700" />
                      <h2 className="text-base font-semibold text-slate-900">
                        Ready-to-Send Landlord Email
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={copyEmail}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedEmail ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Email
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-4 font-sans text-sm text-slate-800">
                    {report.negotiationEmail}
                  </pre>
                </section>
              )}

              {/* Missing Standard Protections */}
              {report.missingProtections.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Missing Standard Protections
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {report.missingProtections.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <p className="text-sm font-semibold text-slate-900">
                          {item.label}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {item.description}
                        </p>
                        <p className="mt-2 text-xs font-medium text-indigo-700">
                          Ask: &ldquo;{item.negotiationQuestion}&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* Dev Chunk Inspector Tab */
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Inspect the exact section headings and clause chunks produced by{" "}
                <code>pdf.js</code> + <code>chunkLeasePages()</code> before sending to
                your decision model.
              </p>
              {chunks.map((chunk) => (
                <div
                  key={chunk.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 text-sm"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-700">
                      {chunk.id} • {chunk.sectionHeading}
                    </span>
                    <span>
                      Page {chunk.pageNumber} • {chunk.charCount} chars
                    </span>
                  </div>
                  <p className="text-slate-800">{chunk.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Short FAQ */}
      <section className="mt-14 border-t border-slate-200 pt-10">
        <h2 className="text-lg font-semibold text-slate-900">
          How It Works &amp; FAQ
        </h2>
        <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          <details className="group p-4" open>
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900">
              How does the scanner analyze my lease?
              <span className="text-slate-400 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-slate-600">
              Your PDF is read locally in your browser and split into individual
              section-labeled clauses. Each clause is screened by a fast
              discriminative decision model that filters out standard boilerplate
              and scores unusual fees, penalties, waivers, and liability shifts—then
              generates a plain-English breakdown and a ready-to-send landlord
              email.
            </p>
          </details>

          <details className="group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900">
              Is my lease stored or used to train AI?
              <span className="text-slate-400 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-slate-600">
              No. Text extraction runs on your device, and extracted clauses are
              processed in memory and discarded immediately after your report is
              returned. Nothing is saved to a database, and no account is required.
            </p>
          </details>

          <details className="group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900">
              Why can&apos;t it scan photographed or image-only PDFs yet?
              <span className="text-slate-400 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-slate-600">
              Scanned paper leases have no embedded text layer. Rather than
              falsely telling you &ldquo;0 Red Flags Found,&rdquo; we block
              unreadable scans automatically. Digital PDFs exported from DocuSign,
              AppFolio, Buildium, or Word work best; OCR support is planned for a
              future update.
            </p>
          </details>

          <details className="group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900">
              What&apos;s the difference between &ldquo;Clear Red Flag&rdquo; and &ldquo;Worth a Second Look&rdquo;?
              <span className="text-slate-400 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-slate-600">
              Each finding is backed by calibrated probability scores. Clauses
              above 85% confidence are marked <strong>Clear Red Flag</strong>;
              borderline or nuanced clauses (below 85%) are labeled{" "}
              <strong>Worth a Second Look</strong> so you can decide what matters
              to you without false-alarm fatigue.
            </p>
          </details>

          <details className="group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900">
              Is this free? And is it legal advice?
              <span className="text-slate-400 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-slate-600">
              The full report and landlord email generator are currently{" "}
              <strong>100% free</strong> during early access. Please note that
              this is an informational review tool, not legal advice—landlord-tenant
              laws vary widely by state and city, so consult a qualified attorney
              for legal questions.
            </p>
          </details>
        </div>
      </section>

      {/* UPL Disclaimer Footer */}
      <footer className="mt-12 border-t border-slate-200 pt-6 text-center text-xs text-slate-500">
        Informational review tool only—not legal advice. Laws governing residential
        leases vary by state and city; consult a qualified tenant attorney for legal
        advice.
      </footer>
    </div>
  );
}
