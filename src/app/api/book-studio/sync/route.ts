import { NextResponse } from "next/server";
import { z } from "zod";
import { addSyncedBookConceptsToRoadmaps, getServerStore } from "@/lib/store";

const SyncBookSchema = z.object({
  bookId: z.string(),
  title: z.string(),
  concepts: z.array(z.string()).min(1),
  sourceType: z.enum(["PDF_UPLOAD", "TITLE_RESEARCH"]),
  modules: z.array(z.enum(["roadmaps", "chat", "mock-interview"])).min(1),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = SyncBookSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid book sync payload" }, { status: 400 });
    }

    const { bookId, title, concepts, sourceType, modules } = parsed.data;
    const store = getServerStore();

    if (modules.includes("roadmaps")) {
      addSyncedBookConceptsToRoadmaps(title, concepts, bookId);
    }
    if (modules.includes("chat")) {
      const citation =
        sourceType === "PDF_UPLOAD" ? "[PDF-grounded chunks]" : "[Overview — no page citation]";
      for (const c of concepts) {
        if (!store.ragNotes.some((n) => n.source === title && n.text.includes(c))) {
          store.ragNotes.unshift({
            source: title,
            text: `${c} — key concept synced from Book Studio (${title}).`,
            citation,
          });
        }
      }
    }

    const existing = store.bookProjects.find((p) => p.id === bookId);
    if (existing) {
      existing.syncedModules = Array.from(new Set([...existing.syncedModules, ...modules]));
    }

    return NextResponse.json({
      synced: true,
      modules,
      message: `Synced ${concepts.length} concept(s) to ${modules.join(", ")}.`,
    });
  } catch {
    return NextResponse.json({ error: "Cross-module sync failed" }, { status: 500 });
  }
}
