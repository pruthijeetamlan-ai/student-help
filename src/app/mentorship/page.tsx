"use client";

import React, { useEffect, useState } from "react";
import { Award, Calendar, CheckCircle2, Star, Users } from "lucide-react";
import { seedMentors, seedPeerReviews } from "@/lib/seed-data";
import type { Mentor, MentorBooking, PeerReview } from "@/lib/types";
import { cn, formatInr } from "@/lib/utils";

export default function MentorshipPage() {
  const [mentors] = useState<Mentor[]>(seedMentors);
  const [reviews, setReviews] = useState<PeerReview[]>(seedPeerReviews);
  const [bookings, setBookings] = useState<MentorBooking[]>([]);
  const [reputation, setReputation] = useState(412);

  // Booking modal state
  const [bookingMentor, setBookingMentor] = useState<Mentor | null>(null);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [topic, setTopic] = useState("");

  // Review form state
  const [artifactType, setArtifactType] = useState<"RESUME" | "PROJECT" | "GITHUB_REPO">("GITHUB_REPO");
  const [artifactName, setArtifactName] = useState("");
  const [artifactUrl, setArtifactUrl] = useState("");
  const [clarity, setClarity] = useState(8);
  const [depth, setDepth] = useState(8);
  const [impact, setImpact] = useState(8);
  const [codeQuality, setCodeQuality] = useState(8);
  const [summary, setSummary] = useState("");
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/mentorship")
      .then((r) => r.json())
      .then((d: { peerReviews?: PeerReview[]; bookings?: MentorBooking[]; userReputation?: number }) => {
        if (d.peerReviews?.length) setReviews(d.peerReviews);
        if (d.bookings) setBookings(d.bookings);
        if (typeof d.userReputation === "number") setReputation(d.userReputation);
      })
      .catch(() => {});
  }, []);

  const bookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingMentor || !selectedSlot || !topic.trim()) return;
    const res = await fetch("/api/mentorship", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "BOOK_MENTOR",
        mentorId: bookingMentor.id,
        slotLabel: selectedSlot,
        topic,
      }),
    });
    const data = (await res.json()) as { booking?: MentorBooking };
    if (data.booking) {
      setBookings((prev) => [data.booking!, ...prev]);
      setFeedbackBanner(`Booked ${bookingMentor.sessionMinutes} min session with ${bookingMentor.name} (${selectedSlot}).`);
      setBookingMentor(null);
      setTopic("");
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artifactName.trim() || !summary.trim()) return;
    const res = await fetch("/api/mentorship", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "SUBMIT_REVIEW",
        artifactType,
        artifactName,
        artifactUrl: artifactUrl || "https://github.com/aarav-builds",
        clarity,
        depth,
        impact,
        codeQuality,
        summary,
      }),
    });
    const data = (await res.json()) as { review?: PeerReview; userReputation?: number };
    if (data.review) {
      setReviews((prev) => [data.review!, ...prev]);
      if (data.userReputation) setReputation(data.userReputation);
      setArtifactName("");
      setArtifactUrl("");
      setSummary("");
      setFeedbackBanner(`Peer review published! Earned +15 reputation (now ${data.userReputation}).`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-rose-500" />
            Peer Reviews & Micro-Mentorship
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Rubric-based code & resume reviews with reputation scores, plus bookable 20–30 min sessions with non-IIT alumni mentors.
          </p>
        </div>
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-3.5 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 self-start">
          Reviewer Reputation: {reputation} pts
        </div>
      </div>

      {feedbackBanner && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {feedbackBanner}
        </div>
      )}

      {/* Alumni Mentors */}
      <section className="space-y-3">
        <h2 className="text-base font-bold">Non-IIT Alumni Mentors (20–30 min Mock Interviews & Office Hours)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mentors.map((mentor) => (
            <div
              key={mentor.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold">{mentor.name}</h3>
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {mentor.role} @ {mentor.company}
                  </p>
                  <p className="text-[11px] text-slate-500">{mentor.almaMater}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-xs font-bold text-amber-600">
                  <Star className="h-3 w-3 fill-current" /> {mentor.rating}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{mentor.bio}</p>
              <div className="flex flex-wrap gap-1.5">
                {mentor.slots.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setBookingMentor(mentor);
                      setSelectedSlot(s);
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] font-medium hover:border-indigo-500 hover:text-indigo-600 transition"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 mt-auto">
                <span>{mentor.sessionMinutes} min • {formatInr(mentor.priceInr)}</span>
                <span>{mentor.sessionsDone} sessions completed</span>
              </div>
            </div>
          ))}
        </div>

        {bookings.length > 0 && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2">
            <p className="text-xs font-bold flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-emerald-600" /> Your Confirmed Sessions
            </p>
            {bookings.map((b) => (
              <p key={b.id} className="text-xs text-slate-700 dark:text-slate-300">
                • <strong>{b.mentorName} ({b.company})</strong> — {b.slotLabel} • Topic: {b.topic}
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Peer Reviews + Submission */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-3">
          <h2 className="text-base font-bold">Rubric-Based Peer Reviews</h2>
          {reviews.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold">
                      {r.artifactType}
                    </span>
                    <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                      <Award className="h-3 w-3" /> {r.badgeAwarded}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold">{r.artifactName}</h3>
                  <p className="text-[11px] text-slate-500">
                    Reviewed by {r.reviewerName} ({r.reviewerReputation} rep)
                  </p>
                </div>
                <span className="rounded-xl bg-indigo-600 text-white px-2.5 py-1 text-sm font-bold">
                  {r.overallScore}/10
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                {(
                  [
                    ["Clarity", r.rubricScores.clarity],
                    ["Depth", r.rubricScores.depth],
                    ["Impact", r.rubricScores.impact],
                    ["Quality", r.rubricScores.codeQuality],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label} className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 py-1.5">
                    <p className="text-[10px] text-slate-500">{label}</p>
                    <p className="text-xs font-bold">{val}/10</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{r.summary}</p>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => void submitReview(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit shadow-sm"
        >
          <h3 className="text-sm font-bold">Submit Rubric Peer Review (+15 rep)</h3>
          <select
            value={artifactType}
            onChange={(e) => setArtifactType(e.target.value as "RESUME" | "PROJECT" | "GITHUB_REPO")}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          >
            <option value="GITHUB_REPO">GitHub Repo</option>
            <option value="PROJECT">Project Demo</option>
            <option value="RESUME">Resume PDF</option>
          </select>
          <input
            value={artifactName}
            onChange={(e) => setArtifactName(e.target.value)}
            placeholder="Repo / Project / Resume name"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <input
            value={artifactUrl}
            onChange={(e) => setArtifactUrl(e.target.value)}
            placeholder="Link URL"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {(
              [
                ["Clarity", clarity, setClarity],
                ["Depth", depth, setDepth],
                ["Impact", impact, setImpact],
                ["Quality", codeQuality, setCodeQuality],
              ] as const
            ).map(([label, val, setter]) => (
              <label key={label} className="space-y-1">
                <span className="flex justify-between">
                  <span>{label}</span>
                  <strong>{val}</strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={val}
                  onChange={(e) => setter(Number(e.target.value))}
                  className={cn("w-full accent-indigo-600")}
                />
              </label>
            ))}
          </div>
          <textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Actionable rubric feedback…"
            rows={3}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Publish Review
          </button>
        </form>
      </section>

      {/* Booking Modal */}
      {bookingMentor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void bookSlot(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 shadow-2xl space-y-4"
          >
            <div>
              <h3 className="text-base font-bold">
                Book {bookingMentor.sessionMinutes}m with {bookingMentor.name}
              </h3>
              <p className="text-xs text-slate-500">
                {bookingMentor.role} @ {bookingMentor.company} • {selectedSlot}
              </p>
            </div>
            <textarea
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="What should you focus on? (e.g. backend mock interview, cold-DM review, GSoC proposal)"
              rows={3}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBookingMentor(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Confirm Free Slot
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
