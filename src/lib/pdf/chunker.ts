import type { ClauseChunk } from "@/lib/types";

export interface ExtractedPage {
  pageNumber: number;
  lines: string[];
}

const MAX_CHUNK_CHARS = 1200;
const MIN_CHUNK_CHARS = 40;

/**
 * Heuristic to detect section headings in residential leases:
 * - "SECTION 7: FEES AND REPAIRS"
 * - "ARTICLE IV - SECURITY DEPOSIT"
 * - "12. EARLY TERMINATION"
 * - Short ALL-CAPS titles like "LATE FEES AND RETURNED CHECKS"
 */
function isSectionHeading(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 90) return false;
  if (trimmed.endsWith(".") && trimmed.split(" ").length > 8) return false;

  if (/^(SECTION|ARTICLE|CLAUSE|PARAGRAPH)\s+[\dIVXLCDM]+[\s.:–-]/i.test(trimmed)) {
    return true;
  }

  // Numbered heading like "12. EARLY TERMINATION" or "4.2 Security Deposit:"
  if (/^\d+(\.\d+)?\.?\s+[A-Z][A-Za-z0-9\s/&,-]{2,65}:?$/.test(trimmed)) {
    const words = trimmed.replace(/^\d+(\.\d+)?\.?\s+/, "").split(/\s+/);
    if (words.length <= 8) return true;
  }

  // Standalone ALL CAPS heading (at least 2 letters, no lowercase)
  if (
    trimmed.length <= 70 &&
    /[A-Z]{2,}/.test(trimmed) &&
    trimmed === trimmed.toUpperCase() &&
    !/^\$?[\d,.\s/%-]+$/.test(trimmed)
  ) {
    return true;
  }

  return false;
}

/**
 * Detects an inline numbered section heading at the start of a paragraph, e.g.:
 * "12. EARLY TERMINATION. Tenant may terminate..." or "4. Security Deposit: Tenant shall..."
 */
function extractInlineHeading(line: string): string | null {
  const match = line.match(
    /^(\d+(\.\d+)?\.?\s+[A-Z][A-Z0-9\s/&,-]{2,45})[.:]\s+\S/
  );
  if (match) {
    return match[1].trim();
  }
  const titleCaseMatch = line.match(
    /^(\d+(\.\d+)?\.?\s+(?:[A-Z][a-z]+(?:\s+(?:and|or|of|for|to|in|the))?\s*){1,5})[.:]\s+\S/
  );
  if (titleCaseMatch && titleCaseMatch[1].length <= 55) {
    return titleCaseMatch[1].trim();
  }
  return null;
}

/**
 * Detects the start of a new numbered clause/sub-clause like "14." or "(a)" or "7.2".
 */
function isNewClauseStart(line: string): boolean {
  const trimmed = line.trim();
  return /^(\d+(\.\d+)?[.)]\s+|\([a-z0-9]{1,3}\)\s+|[a-z][.)]\s+)/i.test(trimmed);
}

/**
 * Splits an overly long paragraph on sentence boundaries so each chunk stays
 * focused for the decision model.
 */
function splitLongParagraph(text: string): string[] {
  if (text.length <= MAX_CHUNK_CHARS) return [text];

  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [text];
  const parts: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (current.length + sentence.length > MAX_CHUNK_CHARS && current.trim().length > 0) {
      parts.push(current.trim());
      current = sentence;
    } else {
      current += sentence;
    }
  }
  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

/**
 * Converts page-by-page extracted lines into context-aware clause chunks,
 * tracking and prepending the active section heading.
 */
export function chunkLeasePages(pages: ExtractedPage[]): ClauseChunk[] {
  const chunks: ClauseChunk[] = [];
  let currentHeading = "General / Preamble";
  let chunkIndex = 1;

  for (const page of pages) {
    let buffer: string[] = [];

    const flushBuffer = () => {
      const joined = buffer
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      buffer = [];

      if (joined.length < MIN_CHUNK_CHARS) return;

      for (const part of splitLongParagraph(joined)) {
        if (part.length < MIN_CHUNK_CHARS) continue;
        chunks.push({
          id: `chunk-${chunkIndex++}`,
          pageNumber: page.pageNumber,
          sectionHeading: currentHeading,
          text: part,
          charCount: part.length,
        });
      }
    };

    for (const rawLine of page.lines) {
      const line = rawLine.trim();

      // Blank line indicates paragraph break
      if (!line) {
        flushBuffer();
        continue;
      }

      // Skip common page footers/headers like "Page 3 of 12" or "Initials: ___"
      if (
        /^page\s+\d+(\s+of\s+\d+)?$/i.test(line) ||
        /^tenant\s+initials?:?\s*[_-]*$/i.test(line)
      ) {
        continue;
      }

      if (isSectionHeading(line)) {
        flushBuffer();
        currentHeading = line.replace(/:$/, "");
        continue;
      }

      const inlineHeading = extractInlineHeading(line);
      if (inlineHeading) {
        flushBuffer();
        currentHeading = inlineHeading;
        buffer.push(line);
        continue;
      }

      if (isNewClauseStart(line) && buffer.length > 0) {
        flushBuffer();
      }

      buffer.push(line);
    }

    flushBuffer();
  }

  return chunks;
}
