"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  GitPullRequest,
  Map,
  MessageSquare,
  Mic,
  ShieldCheck,
  Sparkles,
  Users,
  Wifi,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { seedHackathons } from "@/lib/seed-data";
import { daysUntil, formatDeadlineLabel, formatInr } from "@/lib/utils";

export default function HomePage() {
  const {
    user,
    jobs,
    completedMilestones,
    allMilestones,
    pullRequests,
    overallReadiness,
    pinnedHackathonIds,
    pendingSyncCount,
    isOnline,
    getJobReadiness,
  } = useApp();

  const urgentJobs = [...jobs]
    .filter((j) => Boolean(j.deadline))
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
    .slice(0, 3);

  const pinnedHackathons = seedHackathons.filter((h) => pinnedHackathonIds.includes(h.id));

  const modules = [
    {
      href: "/jobs",
      title: "Verified Off-Campus Jobs",
      desc: "Curated SDE, AI/Data, Security, Cloud & Growth listings with Kanban tracker & Cold-DMs.",
      icon: Briefcase,
      accent: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300",
      badge: `${jobs.length} active`,
    },
    {
      href: "/roadmaps",
      title: "Career Roadmaps (Yr 1–4)",
      desc: "Proof-of-work benchmarks synced live with job eligibility and hackathon deadlines.",
      icon: Map,
      accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300",
      badge: `${completedMilestones.length}/${allMilestones.length} done`,
    },
    {
      href: "/mock-interview",
      title: "AI Mock Interview Studio",
      desc: "Strict JD-grounded voice interview with animated avatar, barge-in & rubric scorecard.",
      icon: Mic,
      accent: "text-violet-600 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-300",
      badge: "Voice + Grounded",
    },
    {
      href: "/book-studio",
      title: "Book-to-Video Studio",
      desc: "PDF & Title research scaled to 10m–12h explainers with Hinglish dual-VTT subtitles.",
      icon: BookOpen,
      accent: "text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300",
      badge: "Dual Ingestion",
    },
    {
      href: "/opensource",
      title: "Open-Source & Hackathons",
      desc: "Beginner repos, GitHub webhook PR logging, GSoC prep & team-matching lobbies.",
      icon: GitPullRequest,
      accent: "text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300",
      badge: `${pullRequests.length} merged PRs`,
    },
    {
      href: "/mentorship",
      title: "Peer Reviews & Mentors",
      desc: "Rubric-based resume/repo audits and 20–30 min non-IIT alumni office hours.",
      icon: Users,
      accent: "text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300",
      badge: "Free Alumni Slots",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="bg-proof-grid relative overflow-hidden rounded-3xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/50 dark:from-slate-900 dark:via-indigo-950/30 dark:to-emerald-950/20 p-5 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/70 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/70 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Built for Non-IIT Engineers • Proof-of-Work Over Pedigree
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Compete for top off-campus internships, GSoC & hackathons — even offline.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Welcome back, <span className="font-semibold text-slate-900 dark:text-white">{user.name}</span>. Every roadmap milestone, merged PR, mock interview scorecard, and peer endorsement rolls up into one verifiable recruiter URL.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                href="/jobs"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
              >
                Explore Verified Jobs <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/mock-interview"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-semibold hover:border-indigo-400 transition"
              >
                <Mic className="h-4 w-4 text-violet-500" /> Start AI Mock
              </Link>
              <Link
                href={`/portfolio/${user.username}`}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-4 py-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition"
              >
                <Award className="h-4 w-4" /> Public Portfolio
              </Link>
            </div>
          </div>

          {/* Live Metrics */}
          <div className="grid grid-cols-2 gap-3 lg:w-80 shrink-0">
            <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">Job Readiness</p>
              <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                {overallReadiness}%
              </p>
              <p className="text-[10px] text-emerald-600 mt-0.5 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Synced to /roadmaps
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">Merged PRs</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {pullRequests.length}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Webhook verified</p>
            </div>
            <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">Reputation</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {user.reputationScore}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Peer + PR badges</p>
            </div>
            <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">Offline Sync</p>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                <Wifi className={`h-4 w-4 ${isOnline ? "text-emerald-500" : "text-amber-500"}`} />
                {isOnline ? "Ready" : "Queued"}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {pendingSyncCount} pending FIFO
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Module Launch Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">Platform Modules</h2>
          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <MessageSquare className="h-3.5 w-3.5" /> Open Hinglish AI Chat
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => {
            const Icon = m.icon;
            return (
              <Link
                key={m.href}
                href={m.href}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-700 hover:shadow-md transition flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${m.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {m.badge}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-bold group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition flex items-center justify-between">
                    {m.title}
                    <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition" />
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {m.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Urgent Deadlines & Pinned Hackathons */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-500" /> Closing Soon (/jobs)
            </h2>
            <Link href="/jobs" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2.5">
            {urgentJobs.map((job) => {
              const r = getJobReadiness(job);
              const d = daysUntil(job.deadline);
              const urgent = d !== null && d <= 7;
              return (
                <Link
                  key={job.id}
                  href="/jobs"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 hover:border-indigo-400 transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {job.company} — {job.role}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatInr(job.stipendMonthlyInr)}/mo • Match {r.score}%
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      urgent
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {formatDeadlineLabel(job.deadline)}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Pinned Hackathons & GSoC
            </h2>
            <Link href="/opensource" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              Team lobbies
            </Link>
          </div>
          <div className="space-y-2.5">
            {pinnedHackathons.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{h.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {h.organizer} • {h.prizePool}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  {formatDeadlineLabel(h.deadline)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
