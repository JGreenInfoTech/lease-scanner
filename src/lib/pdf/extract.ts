"use client";

import type { PdfExtractionResult } from "@/lib/types";
import { chunkLeasePages, type ExtractedPage } from "@/lib/pdf/chunker";

const MIN_TOTAL_CHARS = 100;
const MIN_AVG_CHARS_PER_PAGE = 200;

interface PdfTextItem {
  str: string;
  transform: number[];
  hasEOL?: boolean;
}

/**
 * Reconstructs lines (including true blank paragraph breaks) from PDF.js TextContent items
 * by grouping items with similar vertical (Y) coordinates and comparing gaps against
 * the page's median line height.
 */
function itemsToLines(items: unknown[]): string[] {
  const textItems = items.filter(
    (item): item is PdfTextItem =>
      typeof item === "object" &&
      item !== null &&
      "str" in item &&
      "transform" in item &&
      (item as PdfTextItem).str.trim().length > 0
  );

  if (textItems.length === 0) return [];

  // First pass: estimate the page's typical (median) single-line spacing
  const deltas: number[] = [];
  for (let i = 1; i < textItems.length; i++) {
    const delta = Math.abs(
      (textItems[i].transform[5] ?? 0) - (textItems[i - 1].transform[5] ?? 0)
    );
    if (delta >= 6 && delta <= 28) {
      deltas.push(delta);
    }
  }
  deltas.sort((a, b) => a - b);
  const medianLineHeight =
    deltas.length > 0 ? deltas[Math.floor(deltas.length / 2)] : 14;
  const paragraphGapThreshold = medianLineHeight * 1.45;

  const lines: string[] = [];
  let currentLine = "";
  let lastY: number | null = null;

  const pushCurrentLine = () => {
    const trimmed = currentLine.trim();
    if (trimmed.length > 0) {
      lines.push(trimmed);
    }
    currentLine = "";
  };

  for (const item of textItems) {
    const y = item.transform[5] ?? 0;
    const text = item.str;

    if (lastY !== null) {
      const yDelta = Math.abs(y - lastY);

      if (yDelta > 3) {
        pushCurrentLine();

        // Only insert a paragraph break when the vertical gap clearly exceeds normal line spacing
        if (yDelta > paragraphGapThreshold && lines[lines.length - 1] !== "") {
          lines.push("");
        }
      }
    }

    if (
      currentLine.length > 0 &&
      !currentLine.endsWith(" ") &&
      !text.startsWith(" ")
    ) {
      currentLine += " " + text;
    } else {
      currentLine += text;
    }

    lastY = y;

    if (item.hasEOL) {
      pushCurrentLine();
    }
  }

  pushCurrentLine();

  return lines;
}

/**
 * Extracts text from a PDF entirely client-side using PDF.js, checks for scanned/unreadable PDFs,
 * and splits the document into section-aware clause chunks.
 */
export async function extractLeaseFromPdf(file: File): Promise<PdfExtractionResult> {
  try {
    const pdfjsLib = await import("pdfjs-dist");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
    });

    const pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;

    if (pageCount === 0) {
      await loadingTask.destroy();
      return {
        ok: false,
        reason: "empty_pdf",
        message: "This PDF has no pages.",
        pageCount: 0,
        totalChars: 0,
      };
    }

    const pages: ExtractedPage[] = [];
    let totalChars = 0;

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines = itemsToLines(textContent.items);
      const pageTextLength = lines.join("").replace(/\s+/g, "").length;
      totalChars += pageTextLength;

      pages.push({
        pageNumber: pageNum,
        lines,
      });
    }

    await loadingTask.destroy();

    const avgCharsPerPage = Math.round(totalChars / pageCount);

    // Scanned-PDF Guard: never falsely report "0 Red Flags" on an image-only scan
    if (totalChars < MIN_TOTAL_CHARS || avgCharsPerPage < MIN_AVG_CHARS_PER_PAGE) {
      return {
        ok: false,
        reason: "scanned_pdf",
        message: `This looks like a scanned or image-based PDF (${avgCharsPerPage} readable characters/page across ${pageCount} ${pageCount === 1 ? "page" : "pages"}). To avoid missing red flags, upload a text-based PDF (such as a DocuSign or digital lease export). OCR support is planned for V2.`,
        pageCount,
        totalChars,
        avgCharsPerPage,
      };
    }

    const chunks = chunkLeasePages(pages);

    if (chunks.length === 0) {
      return {
        ok: false,
        reason: "empty_pdf",
        message: "Could not extract any readable clauses from this PDF.",
        pageCount,
        totalChars,
        avgCharsPerPage,
      };
    }

    return {
      ok: true,
      fileName: file.name,
      pageCount,
      totalChars,
      avgCharsPerPage,
      chunks,
    };
  } catch (err) {
    const error = err as { name?: string; message?: string };
    if (error?.name === "PasswordException") {
      return {
        ok: false,
        reason: "encrypted_pdf",
        message: "This PDF is password-protected. Remove the password and try uploading again.",
      };
    }

    return {
      ok: false,
      reason: "parse_error",
      message: error?.message || "Failed to read this PDF file. Please make sure it is a valid PDF.",
    };
  }
}
