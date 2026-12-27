import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { getServerStore, type PerUserSavedState } from "@/lib/store";

const StateUpdateSchema = z.object({
  completedMilestones: z.array(z.string()).optional(),
  bookmarkedJobIds: z.array(z.string()).optional(),
  applications: z.record(z.string(), z.any()).optional(),
  pinnedHackathonIds: z.array(z.string()).optional(),
  transcripts: z.array(z.any()).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, state: null });
  }
  const store = getServerStore();
  const state = store.userStates.get(user.id) ?? null;
  return NextResponse.json({ authenticated: true, userId: user.id, state });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required to save cloud state" }, { status: 401 });
  }
  try {
    const raw = await request.json();
    const parsed = StateUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid user state payload" }, { status: 400 });
    }
    const store = getServerStore();
    const prev: PerUserSavedState = store.userStates.get(user.id) ?? {
      completedMilestones: [],
      bookmarkedJobIds: [],
      applications: {},
      pinnedHackathonIds: [],
      transcripts: [],
      updatedAt: new Date().toISOString(),
    };
    const next: PerUserSavedState = {
      completedMilestones: parsed.data.completedMilestones ?? prev.completedMilestones,
      bookmarkedJobIds: parsed.data.bookmarkedJobIds ?? prev.bookmarkedJobIds,
      applications: (parsed.data.applications as PerUserSavedState["applications"]) ?? prev.applications,
      pinnedHackathonIds: parsed.data.pinnedHackathonIds ?? prev.pinnedHackathonIds,
      transcripts: (parsed.data.transcripts as PerUserSavedState["transcripts"]) ?? prev.transcripts,
      updatedAt: new Date().toISOString(),
    };
    store.userStates.set(user.id, next);
    return NextResponse.json({ saved: true, userId: user.id, updatedAt: next.updatedAt });
  } catch {
    return NextResponse.json({ error: "Failed to save user state" }, { status: 500 });
  }
}
