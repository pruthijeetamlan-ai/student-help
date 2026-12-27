"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  GitPullRequest,
  Printer,
  Quote,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { seedEndorsements, seedHackathons, seedPeerReviews } from "@/lib/seed-data";

export default function PublicPortfolioPage() {
  const params = useParams<{ username: string }>();
  const { user, pullRequests, completedMilestones, allMilestones, pinnedHackathonIds, overallReadiness } = useApp();
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/portfolio/${params.username}`
      : `https://proofgrid.app/portfolio/${params.username}`;

  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const earnedMilestones = allMilestones.filter((m) => completedMilestones.includes(m.id));
  const hackSubmissions = seedHackathons.filter((h) => pinnedHackathonIds.includes(h.id));

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Recruiter-Ready Verifiable Public URL
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void copyLink()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied URL" : "Share Portfolio Link"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold"
          >
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Portfolio Identity Card */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-2xl font-bold text-white shadow-md">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold">{user.name}</h1>
                <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/70 px-2.5 py-0.5 text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                  @{params.username}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {user.college} • Class of {user.gradYear}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center shrink-0">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
              <p className="text-lg font-bold text-emerald-600">{pullRequests.length}</p>
              <p className="text-[10px] text-slate-500">Merged PRs</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
              <p className="text-lg font-bold text-indigo-600">{overallReadiness}%</p>
              <p className="text-[10px] text-slate-500">Readiness</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
              <p className="text-lg font-bold">{user.reputationScore}</p>
              <p className="text-[10px] text-slate-500">Reputation</p>
            </div>
          </div>
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{user.bio}</p>
      </section>

      {/* Verified Merged PRs */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 shadow-sm">
        <h2 className="text-base font-bold flex items-center gap-2">
          <GitPullRequest className="h-5 w-5 text-emerald-600" /> Verified Open-Source Pull Requests
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pullRequests.map((pr) => (
            <a
              key={pr.id}
              href={pr.prUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-indigo-400 transition space-y-1"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {pr.repoFullName}#{pr.prNumber}
                </span>
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-mono text-emerald-700 dark:text-emerald-300">
                  {pr.verifiedHash}
                </span>
              </div>
              <p className="text-xs font-medium">{pr.title}</p>
              <p className="text-[10px] text-slate-500">
                +{pr.additions}/-{pr.deletions} lines • Verified via {pr.source}
              </p>
            </a>
          ))}
        </div>
      </section>

      {/* Peer Review Badges & Mentor Endorsements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 shadow-sm">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600" /> Peer-Review Badges
          </h2>
          {seedPeerReviews.map((r) => (
            <div key={r.id} className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{r.badgeAwarded}</span>
                <span className="text-indigo-600">{r.overallScore}/10</span>
              </div>
              <p className="text-[11px] font-medium">{r.artifactName}</p>
              <p className="text-[11px] text-slate-500">{r.summary}</p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 shadow-sm">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Quote className="h-5 w-5 text-amber-500" /> Mentor Endorsements
          </h2>
          {seedEndorsements.map((e) => (
            <div key={e.id} className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
              <p className="text-xs italic text-slate-700 dark:text-slate-300">“{e.quote}”</p>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold">
                  {e.mentorName} — {e.company}
                </span>
                <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                  {e.skillTag}
                </span>
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* Hackathons & Completed Roadmap Milestones */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" /> Active Hackathon Tracks
            </h2>
            {hackSubmissions.map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-xs font-bold">{h.name}</p>
                <p className="text-[11px] text-slate-500">{h.organizer} • {h.prizePool}</p>
              </div>
            ))}
          </div>
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Completed Roadmap Milestones ({earnedMilestones.length})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {earnedMilestones.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3 w-3" /> {m.title}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
