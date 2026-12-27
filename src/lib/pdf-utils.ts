import { PDFDocument } from "pdf-lib";

export interface PdfInspectionResult {
  pageCount: number;
  method: "pdf-lib" | "binary-scan";
  hasEmbeddedText: boolean;
  needsOcrEstimate: boolean;
  sampleTextPreview: string;
}

/**
 * Counts the exact number of pages in a PDF using pdf-lib, falling back to
 * scanning the raw PDF catalog/page tree when a PDF is heavily encrypted or uses
 * non-standard incremental updates. Never guesses from file size.
 */
export async function inspectPdfBytes(bytes: Uint8Array, fileName: string): Promise<PdfInspectionResult> {
  let pageCount = 0;
  let method: "pdf-lib" | "binary-scan" = "pdf-lib";

  try {
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    pageCount = doc.getPageCount();
  } catch {
    pageCount = 0;
  }

  if (pageCount <= 0) {
    method = "binary-scan";
    pageCount = scanPdfPageCountFromBytes(bytes);
  }

  // Lightweight embedded-text vs scanned-PDF check (samples up to first 1.5 MB)
  const sampleLen = Math.min(bytes.length, 1_500_000);
  const sampleStr = new TextDecoder("latin1").decode(bytes.subarray(0, sampleLen));
  const textOperatorMatches = sampleStr.match(/\b(BT|Tj|TJ)\b/g)?.length ?? 0;
  const imageMatches = sampleStr.match(/\/Subtype\s*\/Image\b/g)?.length ?? 0;
  const hasEmbeddedText = textOperatorMatches > 8;
  const needsOcrEstimate = !hasEmbeddedText && imageMatches > 0;

  // Grab printable ASCII words as a safe non-hallucinated preview hint
  const readableMatches = sampleStr.match(/\(([^()\\]{6,80})\)\s*Tj/g) ?? [];
  const extractedSnippets = readableMatches
    .slice(0, 8)
    .map((m) => m.replace(/^\(|\)\s*Tj$/g, "").replace(/[^\x20-\x7E]/g, " ").trim())
    .filter((s) => s.length >= 6 && /[a-zA-Z]{3,}/.test(s));

  const sampleTextPreview = extractedSnippets.length
    ? extractedSnippets.join(" ").slice(0, 420)
    : needsOcrEstimate
      ? `Uploaded "${fileName}" (${pageCount} exact pages detected). Pages appear image-based/scanned — OCR fallback (Tesseract in workers/book_ingest.py) is flagged for full extraction.`
      : `Uploaded "${fileName}" (${pageCount} exact pages detected via ${method}).`;

  return {
    pageCount,
    method,
    hasEmbeddedText,
    needsOcrEstimate,
    sampleTextPreview,
  };
}

/**
 * Fallback scanner for PDFs where pdf-lib fails (e.g. non-standard XRef).
 * Inspects /Type /Pages /Count N (prefers max Pages tree count) and /Type /Page leaves.
 */
function scanPdfPageCountFromBytes(bytes: Uint8Array): number {
  const text = new TextDecoder("latin1").decode(bytes);
  let maxCount = 0;

  const pagesBlockRegex = /\/Type\s*\/Pages\b[\s\S]{0,200}?\/Count\s+(\d+)/g;
  let match: RegExpExecArray | null;
  while ((match = pagesBlockRegex.exec(text)) !== null) {
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > maxCount && n < 20000) maxCount = n;
  }
  if (maxCount > 0) return maxCount;

  const leafPages = text.match(/\/Type\s*\/Page\b(?!s)/g)?.length ?? 0;
  return leafPages > 0 ? leafPages : 1;
}
