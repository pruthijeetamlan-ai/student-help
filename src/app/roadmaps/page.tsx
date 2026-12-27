"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { seedHackathons, seedRoadmaps } from "@/lib/seed-data";
import type { RoadmapTrack, RoadmapTrackType } from "@/lib/types";
import { cn, formatDeadlineLabel } from "@/lib/utils";

type ActiveTrackKey = RoadmapTrackType | "CUSTOM";

const EXAMPLE_GOALS = [
  "Crack GSoC in Rust",
  "Become an AI/ML Research Intern",
  "AppSec & Bug Bounty",
  "Full-Stack Next.js Engineer",
];

export default function RoadmapsPage() {
  const {
    completedMilestones,
    toggleMilestone,
    jobs,
    getJobReadiness,
    pinnedHackathonIds,
    overallReadiness,
  } = useApp();

  const [tracks, setTracks] = useState<RoadmapTrack[]>(seedRoadmaps);
  const [customTrack, setCustomTrack] = useState<RoadmapTrack | null>(null);
  const [activeTrack, setActiveTrack] = useState<ActiveTrackKey>("SDE");
  const [yearFilter, setYearFilter] = useState<"ALL" | number>("ALL");

  // Loading & error states (BUG 3 fix)
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Open AI goal generator bar (FEATURE 7)
  const [goalInput, setGoalInput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genSource, setGenSource] = useState<string | null>(null);

  const loadRoadmaps = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/roadmaps");
      if (!res.ok) {
        throw new Error(`Failed to load roadmaps (HTTP ${res.status})`);
      }
      const data = (await res.json()) as { tracks?: RoadmapTrack[] };
      if (data.tracks?.length) {
        setTracks(data.tracks);
      } else {
        setTracks(seedRoadmaps);
      }
    } catch {
      setTracks(seedRoadmaps);
      setLoadError("Live roadmap sync is unavailable right now — showing offline cached tracks.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch("/api/roadmaps");
        if (!res.ok) {
          throw new Error(`Failed to load roadmaps (HTTP ${res.status})`);
        }
        const data = (await res.json()) as { tracks?: RoadmapTrack[] };
        if (active) {
          if (typeof window !== "undefined") {
            const savedCustomRaw = localStorage.getItem("proofgrid_custom_roadmap");
            if (savedCustomRaw) {
              try {
                setCustomTrack(JSON.parse(savedCustomRaw) as RoadmapTrack);
              } catch {
                /* ignore invalid local cache */
              }
            }
          }
          setTracks(data.tracks?.length ? data.tracks : seedRoadmaps);
        }
      } catch {
        if (active) {
          setTracks(seedRoadmaps);
          setLoadError("Live roadmap sync is unavailable right now — showing offline cached tracks.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const allTracks: RoadmapTrack[] = useMemo(
    () => (customTrack ? [customTrack, ...tracks] : tracks),
    [customTrack, tracks]
  );

  const track = useMemo(() => {
    if (activeTrack === "CUSTOM" && customTrack) return customTrack;
    return tracks.find((t) => t.slug === activeTrack) ?? tracks[0] ?? seedRoadmaps[0];
  }, [activeTrack, customTrack, tracks]);

  const handleSelectTrack = (slug: ActiveTrackKey) => {
    setActiveTrack(slug);
    setLoadError(null);
    const target = slug === "CUSTOM" ? customTrack : tracks.find((t) => t.slug === slug);
    if (
      yearFilter !== "ALL" &&
      target &&
      !target.milestones.some((m) => m.year === yearFilter)
    ) {
      setYearFilter("ALL");
    }
  };

  const handleGenerateRoadmap = async (e?: React.FormEvent, presetGoal?: string) => {
    e?.preventDefault();
    const goal = (presetGoal ?? goalInput).trim();
    if (goal.length < 3) {
      setGenError("Describe your goal in at least 3 characters (e.g., \"AI/ML intern\").");
      return;
    }
    setGenerating(true);
    setGenError(null);
    setGenSource(null);
    try {
      const res = await fetch("/api/roadmaps/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal }),
      });
      const data = (await res.json()) as {
        track?: RoadmapTrack;
        generator?: string;
        error?: string;
      };
      if (!res.ok || !data.track) {
        setGenError(data.error ?? "Could not generate a roadmap for that goal.");
        return;
      }
      setCustomTrack(data.track);
      setActiveTrack("CUSTOM");
      setYearFilter("ALL");
      setGenSource(
        data.generator === "openai" ? "Generated via AI LLM" : "Generated via ProofGrid Goal Planner"
      );
      setGoalInput(goal);
      if (typeof window !== "undefined") {
        localStorage.setItem("proofgrid_custom_roadmap", JSON.stringify(data.track));
      }
    } catch {
      setGenError("Network error while generating roadmap. Check your connection and retry.");
    } finally {
      setGenerating(false);
    }
  };

  const visibleMilestones = useMemo(
    () =>
      (track?.milestones ?? []).filter(
        (m) => yearFilter === "ALL" || m.year === yearFilter
      ),
    [track, yearFilter]
  );

  const trackDone = (track?.milestones ?? []).filter((m) =>
    completedMilestones.includes(m.id)
  ).length;
  const trackTotal = track?.milestones?.length ?? 0;
  const trackPct = trackTotal ? Math.round((trackDone / trackTotal) * 100) : 0;

  const syncedJobs = useMemo(() => {
    if (activeTrack === "CUSTOM") return jobs.slice(0, 4);
    const exact = jobs.filter((j) =>
      activeTrack === "PRODUCT" ? j.track === "GROWTH" : j.track === activeTrack
    );
    return exact.length > 0 ? exact : jobs.slice(0, 3);
  }, [activeTrack, jobs]);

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
            Describe any career goal to generate a custom Year 1–4 roadmap, or pick one of the 5 core tracks below.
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

      {/* Open AI Goal Search Bar (FEATURE 7) */}
      <section className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/30 dark:from-slate-900 dark:via-indigo-950/20 dark:to-emerald-950/10 p-4 sm:p-5 shadow-sm space-y-3">
        <form
          onSubmit={(e) => void handleGenerateRoadmap(e)}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              placeholder="Describe any goal (e.g., Crack Google STEP, Master RAG & LLMs, Robotics / ROS2)…"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white shrink-0 transition"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {generating ? "Generating…" : "Generate Roadmap"}
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-500 font-medium">Try:</span>
          {EXAMPLE_GOALS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => void handleGenerateRoadmap(undefined, g)}
              className="rounded-full border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900 px-2.5 py-0.5 font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 transition"
            >
              {g}
            </button>
          ))}
          {genSource && (
            <span className="ml-auto rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
              {genSource}
            </span>
          )}
        </div>
        {genError && (
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {genError}
          </p>
        )}
      </section>

      {/* Track Shortcut Tabs (5 core tracks + Custom AI track) */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {allTracks.map((t) => (
          <button
            key={t.slug}
            type="button"
            onClick={() => handleSelectTrack(t.slug)}
            className={cn(
              "shrink-0 rounded-xl border px-4 py-2 text-xs font-bold transition inline-flex items-center gap-1.5",
              activeTrack === t.slug
                ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
            )}
          >
            {t.slug === "CUSTOM" && <Sparkles className="h-3.5 w-3.5" />}
            {t.slug === "CUSTOM" ? "Custom AI Goal" : t.slug.replace("_", " / ")}
          </button>
        ))}
      </div>

      {/* Offline / API Warning State */}
      {loadError && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {loadError}
          </span>
          <button
            type="button"
            onClick={() => void loadRoadmaps()}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-400 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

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
                {trackDone}/{trackTotal} ({trackPct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all"
                style={{ width: `${trackPct}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(["ALL", 1, 2, 3, 4] as const).map((y) => {
                const count =
                  y === "ALL"
                    ? trackTotal
                    : track.milestones.filter((m) => m.year === y).length;
                return (
                  <button
                    key={String(y)}
                    type="button"
                    onClick={() => setYearFilter(y)}
                    className={cn(
                      "rounded-full px-3 py-1 text-[11px] font-semibold transition",
                      yearFilter === y
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    )}
                  >
                    {y === "ALL" ? `All Years (${count})` : `Year ${y} (${count})`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Loading Skeleton */}
          {isLoading ? (
            <div className="space-y-3" aria-label="Loading roadmap milestones">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 animate-pulse space-y-2.5"
                >
                  <div className="h-3 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-3 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
                </div>
              ))}
            </div>
          ) : visibleMilestones.length === 0 ? (
            /* Clear empty state — never shows blank screen */
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
              <p className="text-sm font-bold">
                No milestones specifically tagged for Year {yearFilter} on {track.title}.
              </p>
              <p className="text-xs text-slate-500">
                View all years on this track, or generate a custom roadmap for Year {yearFilter} using the goal bar above.
              </p>
              <button
                type="button"
                onClick={() => setYearFilter("ALL")}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Show All Years ({trackTotal})
              </button>
            </div>
          ) : (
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
          )}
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
