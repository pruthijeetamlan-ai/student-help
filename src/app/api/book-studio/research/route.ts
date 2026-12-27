import { NextResponse } from "next/server";
import { z } from "zod";
import { generateBookProject } from "@/lib/book-engine";
import { getServerStore } from "@/lib/store";

const ResearchSchema = z.object({
  sourceType: z.enum(["PDF_UPLOAD", "TITLE_RESEARCH"]),
  title: z.string().min(2).max(160),
  author: z.string().max(120).optional(),
  totalPages: z.number().int().min(10).max(2500).optional(),
  languageMode: z.enum(["ENGLISH", "HINGLISH"]).default("HINGLISH"),
  extractedPdfTextPreview: z.string().max(5000).optional(),
});

export async function GET() {
  const store = getServerStore();
  return NextResponse.json({ projects: store.bookProjects });
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = ResearchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid book studio input" }, { status: 400 });
    }

    const { sourceType, title, author, languageMode, extractedPdfTextPreview } = parsed.data;
    let resolvedAuthor = author?.trim() || "";
    let resolvedPages = parsed.data.totalPages ?? 180;
    let topics: string[] = [];
    let metadataSource = sourceType === "PDF_UPLOAD" ? "Uploaded PDF (PyMuPDF + OCR plan)" : "Metadata Fallback";

    // Attempt live Open Library metadata synthesis for title-only research
    if (sourceType === "TITLE_RESEARCH") {
      try {
        const res = await fetch(
          `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&limit=1`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            docs?: Array<{
              title?: string;
              author_name?: string[];
              number_of_pages_median?: number;
              subject?: string[];
            }>;
          };
          const doc = data.docs?.[0];
          if (doc) {
            if (!resolvedAuthor && doc.author_name?.[0]) resolvedAuthor = doc.author_name[0];
            if (!parsed.data.totalPages && doc.number_of_pages_median) {
              resolvedPages = doc.number_of_pages_median;
            }
            if (doc.subject?.length) {
              topics = doc.subject
                .filter((s) => s.length < 36)
                .slice(0, 5);
            }
            metadataSource = "Open Library Live API";
          }
        }
      } catch {
        // Offline or network restricted — gracefully continue with deterministic synthesis
        metadataSource = "Offline Metadata Synthesis";
      }
    }

    const project = generateBookProject({
      title,
      author: resolvedAuthor || "Community Reference",
      sourceType,
      totalPages: resolvedPages,
      languageMode,
      extractedPdfTextPreview,
      topics,
    });

    const store = getServerStore();
    store.bookProjects.unshift(project);

    return NextResponse.json({
      project,
      metadataSource,
      workerNote:
        "Async BullMQ/Celery worker spec ready (workers/book_ingest.py + workers/render-video.ts).",
    });
  } catch {
    return NextResponse.json({ error: "Book ingestion failed" }, { status: 500 });
  }
}
