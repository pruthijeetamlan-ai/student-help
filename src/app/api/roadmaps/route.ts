import { NextResponse } from "next/server";
import { getServerStore } from "@/lib/store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const trackSlug = searchParams.get("track");
  const yearParam = searchParams.get("year");

  const store = getServerStore();
  let tracks = store.roadmaps;

  if (trackSlug) {
    const matched = tracks.find(
      (t) => t.slug.toLowerCase() === trackSlug.toLowerCase()
    );
    if (!matched) {
      return NextResponse.json(
        { error: `Roadmap track "${trackSlug}" not found.` },
        { status: 404 }
      );
    }
    tracks = [matched];
  }

  if (yearParam && yearParam !== "ALL") {
    const yr = Number(yearParam);
    if (!Number.isNaN(yr)) {
      tracks = tracks.map((t) => ({
        ...t,
        milestones: t.milestones.filter((m) => m.year === yr),
      }));
    }
  }

  return NextResponse.json({
    tracks,
    completedMilestones: Array.from(store.completedMilestones),
  });
}
