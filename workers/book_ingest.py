"""
ProofGrid — Book-to-Video Ingestion Worker (PyMuPDF + OCR Fallback + Map-Reduce Chunking)
Runs as an async Celery/Redis worker container alongside the Next.js app.

Requirements:
  pip install -r workers/requirements.txt
  System packages: tesseract-ocr, ffmpeg
"""

from __future__ import annotations

import json
import math
import os
import sys
from dataclasses import dataclass, asdict
from typing import List, Optional

try:
    import fitz  # PyMuPDF
except ImportError:
    fitz = None

try:
    import pytesseract
    from PIL import Image
    import io
except ImportError:
    pytesseract = None


@dataclass
class PageChunk:
    page_number: int
    chunk_index: int
    text: str
    citation_tag: str
    ocr_used: bool


@dataclass
class VolumePlan:
    total_pages: int
    tier: str
    target_total_minutes: int
    episode_count: int
    minutes_per_episode: int
    strategy: str


def compute_volume_plan(total_pages: int) -> VolumePlan:
    """Volume-Adaptive Depth Scaling (under 150p -> 10-20m; 1000+p -> 8-12+ hrs)."""
    if total_pages <= 150:
        mins = max(10, min(20, round(total_pages * 0.14)))
        return VolumePlan(
            total_pages=total_pages,
            tier="COMPACT_EXPLAINER",
            target_total_minutes=mins,
            episode_count=1,
            minutes_per_episode=mins,
            strategy="Single-pass structured synthesis with visual slides",
        )
    if total_pages <= 450:
        episodes = max(3, math.ceil(total_pages / 80))
        per_ep = 22
        return VolumePlan(
            total_pages=total_pages,
            tier="DEEP_DIVE_MINI_SERIES",
            target_total_minutes=episodes * per_ep,
            episode_count=episodes,
            minutes_per_episode=per_ep,
            strategy="Chapter-level Map-Reduce with concept dependency graph",
        )
    if total_pages <= 900:
        episodes = max(8, math.ceil(total_pages / 70))
        per_ep = 28
        return VolumePlan(
            total_pages=total_pages,
            tier="COURSE_SERIES",
            target_total_minutes=episodes * per_ep,
            episode_count=episodes,
            minutes_per_episode=per_ep,
            strategy="Hierarchical 2-tier Map-Reduce (section -> chapter -> course)",
        )
    episodes = max(16, math.ceil(total_pages / 60))
    per_ep = 32
    return VolumePlan(
        total_pages=total_pages,
        tier="TEXTBOOK_MASTER_SERIES",
        target_total_minutes=episodes * per_ep,
        episode_count=episodes,
        minutes_per_episode=per_ep,
        strategy="Hierarchical 3-tier Map-Reduce (page -> section -> chapter -> series)",
    )


def extract_pdf_with_ocr_fallback(
    pdf_path: str,
    chunk_chars: int = 1800,
    overlap_chars: int = 200,
    ocr_min_chars: int = 40,
) -> tuple[List[PageChunk], VolumePlan]:
    """
    Extracts exact page-numbered text using PyMuPDF.
    Falls back to Tesseract OCR for scanned pages whose extracted text < ocr_min_chars.
    Tags every chunk with `[PDF p.X]` for anti-hallucination grounding.
    """
    if fitz is None:
        raise RuntimeError("PyMuPDF (fitz) is not installed. Run: pip install pymupdf")

    doc = fitz.open(pdf_path)
    chunks: List[PageChunk] = []
    chunk_idx = 0

    for i, page in enumerate(doc):
        page_num = i + 1
        text = page.get_text("text").strip()
        ocr_used = False

        if len(text) < ocr_min_chars and pytesseract is not None:
            pix = page.get_pixmap(dpi=200)
            img = Image.open(io.BytesIO(pix.tobytes("png")))
            text = pytesseract.image_to_string(img).strip()
            ocr_used = True

        if not text:
            continue

        start = 0
        while start < len(text):
            end = min(len(text), start + chunk_chars)
            piece = text[start:end].strip()
            if piece:
                chunks.append(
                    PageChunk(
                        page_number=page_num,
                        chunk_index=chunk_idx,
                        text=piece,
                        citation_tag=f"[PDF p.{page_num}]",
                        ocr_used=ocr_used,
                    )
                )
                chunk_idx += 1
            if end == len(text):
                break
            start = max(0, end - overlap_chars)

    plan = compute_volume_plan(len(doc))
    doc.close()
    return chunks, plan


def main():
    if len(sys.argv) < 2:
        print("Usage: python workers/book_ingest.py <path-to-pdf> [output-json]")
        sys.exit(1)

    pdf_path = sys.argv[1]
    out_path = sys.argv[2] if len(sys.argv) > 2 else "book_chunks.json"

    if not os.path.exists(pdf_path):
        print(f"PDF not found: {pdf_path}", file=sys.stderr)
        sys.exit(1)

    chunks, plan = extract_pdf_with_ocr_fallback(pdf_path)
    payload = {
        "sourceType": "PDF_UPLOAD",
        "plan": asdict(plan),
        "chunkCount": len(chunks),
        "chunks": [asdict(c) for c in chunks],
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    print(f"Extracted {len(chunks)} page-grounded chunks ({plan.tier}) -> {out_path}")


if __name__ == "__main__":
    main()
