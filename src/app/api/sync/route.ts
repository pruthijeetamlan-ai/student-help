import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerStore } from "@/lib/store";

const SyncPayloadSchema = z.object({
  clientEventId: z.string().min(4),
  mutationType: z.enum([
    "BOOKMARK_TOGGLE",
    "APPLICATION_UPDATE",
    "MILESTONE_TOGGLE",
    "HACKATHON_PIN",
    "INTERVIEW_SAVE",
    "BOOK_SYNC",
  ]),
  payload: z.record(z.string(), z.unknown()),
  clientTime: z.string(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = SyncPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid sync payload" }, { status: 400 });
    }

    const store = getServerStore();
    const { clientEventId, mutationType, payload } = parsed.data;

    // Idempotency check
    if (store.processedSyncIds.has(clientEventId)) {
      return NextResponse.json({ status: "duplicate_ignored", clientEventId });
    }

    if (mutationType === "MILESTONE_TOGGLE") {
      const milestoneId = String(payload.milestoneId ?? "");
      const completed = Boolean(payload.completed);
      if (milestoneId) {
        if (completed) store.completedMilestones.add(milestoneId);
        else store.completedMilestones.delete(milestoneId);
      }
    }

    store.processedSyncIds.add(clientEventId);

    return NextResponse.json({
      status: "synced",
      clientEventId,
      mutationType,
      processedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({ error: "Sync processing failed" }, { status: 500 });
  }
}
