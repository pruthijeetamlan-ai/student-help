import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerStore } from "@/lib/store";

const BookingSchema = z.object({
  action: z.literal("BOOK_MENTOR"),
  mentorId: z.string(),
  slotLabel: z.string(),
  topic: z.string().min(3).max(200),
});

const ReviewSchema = z.object({
  action: z.literal("SUBMIT_REVIEW"),
  artifactType: z.enum(["RESUME", "PROJECT", "GITHUB_REPO"]),
  artifactName: z.string().min(2).max(120),
  artifactUrl: z.string().min(4),
  clarity: z.number().min(1).max(10),
  depth: z.number().min(1).max(10),
  impact: z.number().min(1).max(10),
  codeQuality: z.number().min(1).max(10),
  summary: z.string().min(8).max(500),
});

export async function GET() {
  const store = getServerStore();
  return NextResponse.json({
    mentors: store.mentors,
    bookings: store.bookings,
    peerReviews: store.peerReviews,
    endorsements: store.endorsements,
    userReputation: store.user.reputationScore,
  });
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const store = getServerStore();

    if (raw?.action === "BOOK_MENTOR") {
      const parsed = BookingSchema.safeParse(raw);
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid booking details" }, { status: 400 });
      }
      const mentor = store.mentors.find((m) => m.id === parsed.data.mentorId);
      if (!mentor) {
        return NextResponse.json({ error: "Mentor not found" }, { status: 404 });
      }
      const booking = {
        id: `bkg_${Date.now()}`,
        mentorId: mentor.id,
        mentorName: mentor.name,
        company: mentor.company,
        slotLabel: parsed.data.slotLabel,
        topic: parsed.data.topic,
        status: "CONFIRMED" as const,
        createdAt: new Date().toISOString(),
      };
      store.bookings.unshift(booking);
      return NextResponse.json({ booking });
    }

    const parsed = ReviewSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid peer review rubric" }, { status: 400 });
    }
    const { clarity, depth, impact, codeQuality } = parsed.data;
    const overallScore = Number(((clarity + depth + impact + codeQuality) / 4).toFixed(1));
    const review = {
      id: `rev_${Date.now()}`,
      reviewerName: store.user.name,
      reviewerReputation: store.user.reputationScore + 15,
      artifactType: parsed.data.artifactType,
      artifactName: parsed.data.artifactName,
      artifactUrl: parsed.data.artifactUrl,
      rubricScores: { clarity, depth, impact, codeQuality },
      overallScore,
      summary: parsed.data.summary,
      badgeAwarded: overallScore >= 8 ? "Peer Rubric Gold" : "Rubric Reviewed",
      createdAt: new Date().toISOString(),
    };
    store.peerReviews.unshift(review);
    store.user.reputationScore += 15;
    return NextResponse.json({ review, userReputation: store.user.reputationScore });
  } catch {
    return NextResponse.json({ error: "Mentorship action failed" }, { status: 500 });
  }
}
