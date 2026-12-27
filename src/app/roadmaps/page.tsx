"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  Clock,
  Map as MapIcon,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { seedHackathons, seedRoadmaps } from "@/lib/seed-data";
import type { RoadmapTrackType } from "@/lib/types";
import { cn, formatDeadlineLabel } from "@/lib/utils";

export default function RoadmapsPage() {
  const {
    completedMilestones,
    toggleMilestone,
    jobs,
    getJobReadiness,
    pinnedHackathonIds,
    overallReadiness,
  } = useApp();

  const [activeTrack, setActiveTrack] = useState<RoadmapTrackType>("SDE");
  const [yearFilter, setYearFilter] = useState<"ALL" | number>("ALL");

  const track = seedRoadmaps.find((t) => t.slug === activeTrack) ?? seedRoadmaps[0];
  const visibleMilestones = useMemo(
    () => track.milestones.filter((m) => yearFilter === "ALL" || m.year === yearFilter),
    [track, yearFilter]
  );

  const trackDone = track.milestones.filter((m) => completedMilestones.includes(m.id)).length;
  const trackPct = track.milestones.length
    ? Math.round((trackDone / track.milestones.length) * 100)
    : 0;

  const syncedJobs = jobs.filter((j) =>
    activeTrack === "PRODUCT" ? j.track === "GROWTH" : j.track === activeTrack
  );
  const pinnedHacks = seedHackathons.filter((h) => pinnedHackathonIds.includes(h.id));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <MapIcon className="h-6 w-6 text-emerald-600" />
            Interactive Career Roadmaps
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Year-by-year skill milestones (Years 1–4) with proof-of-work benchmarks synced live to /jobs eligibility and pinned hackathons.
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 flex items-center gap-3 self-start">
          <Target className="h-5 w-5 text-emerald-600" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Global Job Readiness
            </p>
            <p className="text-lg font-bold text-emerald-800 dark:text-emerald-200 leading-none">
              {overallReadiness}%
            </p>
          </div>
        </div>
      </div>

      {/* Track Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {seedRoadmaps.map((t) => (
          <button
            key={t.slug}
            type="button"
            onClick={() => setActiveTrack(t.slug)}
            className={cn(
              "shrink-0 rounded-xl border px-4 py-2 text-xs font-bold transition",
              activeTrack === t.slug
                ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
            )}
          >
            {t.slug.replace("_", " / ")}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Milestones */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">{track.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{track.description}</p>
              </div>
              <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                {trackDone}/{track.milestones.length} ({trackPct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all"
                style={{ width: `${trackPct}%` }}
              />
            </div>
            <div className="flex gap-1.5 pt-1">
              {(["ALL", 1, 2, 3, 4] as const).map((y) => (
                <button
                  key={String(y)}
                  type="button"
                  onClick={() => setYearFilter(y)}
                  className={cn(
                    "rounded-full px-3 py-1 text-[11px] font-semibold transition",
                    yearFilter === y
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  )}
                >
                  {y === "ALL" ? "All Years" : `Year ${y}`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {visibleMilestones.map((m) => {
              const done = completedMilestones.includes(m.id);
              return (
                <button
                  key={m.id}
                  id={m.id}
                  type="button"
                  onClick={() => void toggleMilestone(m.id)}
                  className={cn(
                    "w-full text-left rounded-2xl border p-4 transition flex items-start gap-3.5 shadow-sm",
                    done
                      ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400"
                  )}
                >
                  <div className="mt-0.5 shrink-0">
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold">
                        Year {m.year}
                      </span>
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> ~{m.estimatedHours}h
                      </span>
                    </div>
                    <h3 className={cn("text-sm font-bold", done && "line-through opacity-80")}>
                      {m.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{m.description}</p>
                    <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-lg px-2.5 py-1.5 inline-flex items-center gap-1.5">
                      <Sparkles className="h-3 w-3 shrink-0" /> Proof-of-Work Benchmark: {m.powBenchmark}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {m.skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Synced Eligibility & Hackathons */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-bold">Live Internship Eligibility</h3>
            <p className="text-xs text-slate-500">
              Toggle milestones to watch your live match scores update offline and online.
            </p>
            <div className="space-y-2.5">
              {syncedJobs.map((job) => {
                const r = getJobReadiness(job);
                return (
                  <Link
                    key={job.id}
                    href="/jobs"
                    className="block rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 hover:border-indigo-400 transition"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{job.company}</span>
                      <span className={r.score >= 70 ? "text-emerald-600" : "text-amber-600"}>
                        {r.score}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{job.role}</p>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-2">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          r.score >= 70 ? "bg-emerald-500" : "bg-amber-500"
                        )}
                        style={{ width: `${r.score}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-amber-500" /> Pinned Hackathons
            </h3>
            {pinnedHacks.length === 0 ? (
              <p className="text-xs text-slate-500">
                Pin a hackathon from <Link href="/opensource" className="text-indigo-600 underline">/opensource</Link> to align deadlines.
              </p>
            ) : (
              <div className="space-y-2">
                {pinnedHacks.map((h) => (
                  <div key={h.id} className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 p-3">
                    <p className="text-xs font-semibold">{h.name}</p>
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                      {formatDeadlineLabel(h.deadline)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
