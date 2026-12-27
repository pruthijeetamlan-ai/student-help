"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Briefcase,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Kanban,
  LayoutList,
  Mail,
  Mic,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import type { ApplicationStage, JobListing, JobTrack } from "@/lib/types";
import {
  buildColdDmTemplate,
  cn,
  daysUntil,
  formatDeadlineLabel,
  formatInr,
  formatVerifiedDate,
} from "@/lib/utils";

const TRACK_LABELS: Record<"ALL" | JobTrack, string> = {
  ALL: "All Tracks",
  SDE: "SDE",
  AI_DATA: "AI / Data",
  SECURITY: "Security",
  IT_CLOUD: "IT / Cloud",
  GROWTH: "Growth",
};

const KANBAN_STAGES: Array<{ id: ApplicationStage; label: string; color: string }> = [
  { id: "SAVED", label: "Saved", color: "bg-slate-200/70 dark:bg-slate-800" },
  { id: "APPLIED", label: "Applied", color: "bg-blue-100 dark:bg-blue-950/60" },
  { id: "REFERRAL_REQUESTED", label: "Referral Sent", color: "bg-indigo-100 dark:bg-indigo-950/60" },
  { id: "INTERVIEWING", label: "Interviewing", color: "bg-amber-100 dark:bg-amber-950/60" },
  { id: "OFFER", label: "Offer", color: "bg-emerald-100 dark:bg-emerald-950/60" },
];

export default function JobsPage() {
  const {
    user,
    jobs,
    bookmarkedJobIds,
    applications,
    pullRequests,
    toggleBookmark,
    updateApplicationStage,
    getJobReadiness,
  } = useApp();

  const [view, setView] = useState<"board" | "kanban">("board");
  const [companyScope, setCompanyScope] = useState<"ALL" | "FAANG">("ALL");
  const [track, setTrack] = useState<"ALL" | JobTrack>("ALL");
  const [year, setYear] = useState<"ALL" | number>("ALL");
  const [onlySaved, setOnlySaved] = useState(false);
  const [search, setSearch] = useState("");
  const [dmJob, setDmJob] = useState<JobListing | null>(null);
  const [dmChannel, setDmChannel] = useState<"linkedin" | "email" | "x">("linkedin");
  const [recipient, setRecipient] = useState("");
  const [copied, setCopied] = useState(false);

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (companyScope === "FAANG" && j.companyTier !== "FAANG") return false;
      if (track !== "ALL" && j.track !== track) return false;
      if (year !== "ALL" && !j.eligibleYears.includes(year)) return false;
      if (onlySaved && !bookmarkedJobIds.includes(j.id)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          j.company.toLowerCase().includes(q) ||
          j.role.toLowerCase().includes(q) ||
          j.location.toLowerCase().includes(q) ||
          (j.eligibilityText?.toLowerCase().includes(q) ?? false) ||
          j.requiredSkills.some((s) => s.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [jobs, companyScope, track, year, onlySaved, search, bookmarkedJobIds]);

  const topPrRepo = pullRequests[0]?.repoFullName ?? "oppia/oppia";
  const dmText = dmJob
    ? buildColdDmTemplate({
        channel: dmChannel,
        company: dmJob.company,
        role: dmJob.role,
        studentName: user.name,
        college: user.college,
        year: user.academicYear,
        topPrRepo,
        portfolioUrl: `https://proofgrid.app/portfolio/${user.username}`,
        recipientName: recipient,
      })
    : "";

  const copyDm = async () => {
    await navigator.clipboard.writeText(dmText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    if (dmJob) {
      await updateApplicationStage(dmJob.id, "REFERRAL_REQUESTED", undefined, recipient || undefined);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Briefcase className="h-6 w-6 text-indigo-600" />
            Verified Off-Campus Internships
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Curated SDE, AI/Data, Security, IT/Cloud & Growth roles. Offline-cached in IndexedDB with automated eligibility matching.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 self-start">
          <button
            type="button"
            onClick={() => setView("board")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              view === "board" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-300"
            )}
          >
            <LayoutList className="h-3.5 w-3.5" /> Board
          </button>
          <button
            type="button"
            onClick={() => setView("kanban")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              view === "kanban" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-300"
            )}
          >
            <Kanban className="h-3.5 w-3.5" /> Kanban Tracker
          </button>
        </div>
      </div>

      {/* Policy Badge + Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setCompanyScope("ALL")}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-bold transition",
                  companyScope === "ALL"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300"
                )}
              >
                All Companies ({jobs.length})
              </button>
              <button
                type="button"
                onClick={() => setCompanyScope("FAANG")}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-bold transition",
                  companyScope === "FAANG"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300"
                )}
              >
                FAANG ({jobs.filter((j) => j.companyTier === "FAANG").length})
              </button>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Medical & Healthcare Excluded
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnlySaved((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
              onlySaved
                ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            )}
          >
            <Bookmark className="h-3.5 w-3.5" /> Saved ({bookmarkedJobIds.length})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search STEP, Microsoft Explore, GSoC, FAANG, TypeScript, pgvector…"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto">
            {(["ALL", 1, 2, 3, 4] as const).map((y) => (
              <button
                key={String(y)}
                type="button"
                onClick={() => setYear(y)}
                className={cn(
                  "shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition",
                  year === y
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                )}
              >
                {y === "ALL" ? "All Years" : `Yr ${y}`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(Object.keys(TRACK_LABELS) as Array<"ALL" | JobTrack>).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTrack(key)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition",
                track === key
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              )}
            >
              {TRACK_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Board View */}
      {view === "board" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredJobs.map((job) => {
            const readiness = getJobReadiness(job);
            const saved = bookmarkedJobIds.includes(job.id);
            const app = applications[job.id];
            const d = daysUntil(job.deadline);
            const urgent = d !== null && d <= 7;
            const yearEligible = job.eligibleYears.includes(user.academicYear);

            return (
              <div
                key={job.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      {job.companyTier === "FAANG" && (
                        <span className="rounded-md bg-amber-100 dark:bg-amber-950/70 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                          FAANG
                        </span>
                      )}
                      {job.programType === "GSOC" && (
                        <span className="rounded-md bg-sky-100 dark:bg-sky-950/70 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-300">
                          GSoC
                        </span>
                      )}
                      <span className="rounded-md bg-indigo-50 dark:bg-indigo-950/70 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                        {TRACK_LABELS[job.track]}
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1",
                          urgent
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        )}
                      >
                        <Clock className="h-3 w-3" /> {formatDeadlineLabel(job.deadline, "Verify on official portal")}
                      </span>
                      {yearEligible && (
                        <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Yr {user.academicYear} Eligible
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold">{job.role}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {job.company} • {job.location} • {job.stipendMonthlyInr ? `${formatInr(job.stipendMonthlyInr)}/mo` : "See official portal"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleBookmark(job.id)}
                    className={cn(
                      "rounded-xl border p-2 transition",
                      saved
                        ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-400 hover:text-indigo-500"
                    )}
                    aria-label="Toggle bookmark"
                  >
                    <Bookmark className={cn("h-4 w-4", saved && "fill-current")} />
                  </button>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {job.description}
                </p>

                {/* Verified Eligibility, Deadline Note & Last-Verified Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-2.5 text-[11px]">
                  <div>
                    <span className="font-semibold text-slate-500">Eligibility:</span>{" "}
                    <span className="text-slate-800 dark:text-slate-200">
                      {job.eligibilityText ?? `Year ${job.eligibleYears.join(", ")}`}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Last Verified:</span>{" "}
                    <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                      {formatVerifiedDate(job.lastVerifiedAt)} ({job.verifiedSource})
                    </span>
                  </div>
                  {job.deadlineNote && (
                    <div className="sm:col-span-2 text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-500">Deadline note:</span> {job.deadlineNote}
                    </div>
                  )}
                </div>

                {/* Automated Eligibility Match Bar */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-500" /> Automated Match Score
                    </span>
                    <span className={cn("font-bold", readiness.score >= 70 ? "text-emerald-600" : "text-amber-600")}>
                      {readiness.score}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        readiness.score >= 70 ? "bg-emerald-500" : "bg-amber-500"
                      )}
                      style={{ width: `${readiness.score}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {readiness.matched.map((s) => (
                      <span
                        key={s}
                        className="rounded-full bg-emerald-100/80 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-300"
                      >
                        ✓ {s}
                      </span>
                    ))}
                    {readiness.missing.map((s) => (
                      <span
                        key={s}
                        className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400"
                      >
                        Gap: {s}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1 mt-auto">
                  <select
                    value={app?.stage ?? ""}
                    onChange={(e) => {
                      if (e.target.value) {
                        void updateApplicationStage(job.id, e.target.value as ApplicationStage);
                      }
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-medium outline-none"
                  >
                    <option value="">Track in Kanban…</option>
                    {KANBAN_STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setDmJob(job);
                      setRecipient("");
                      setCopied(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition"
                  >
                    <Mail className="h-3.5 w-3.5" /> Cold-DM
                  </button>
                  <Link
                    href={`/mock-interview?jobId=${job.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/50 px-3 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 transition"
                  >
                    <Mic className="h-3.5 w-3.5" /> Mock JD
                  </Link>
                  <a
                    href={job.applyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                  >
                    Apply <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Kanban Application & Referral Tracker */
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 min-w-[920px]">
            {KANBAN_STAGES.map((stage) => {
              const items = Object.values(applications).filter((a) => a.stage === stage.id);
              return (
                <div
                  key={stage.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 p-3 flex flex-col gap-2.5 min-h-[320px]"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold">{stage.label}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", stage.color)}>
                      {items.length}
                    </span>
                  </div>
                  {items.map((app) => {
                    const job = jobs.find((j) => j.id === app.jobId);
                    if (!job) return null;
                    return (
                      <div
                        key={app.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 shadow-sm space-y-2"
                      >
                        <div>
                          <p className="text-xs font-bold">{job.company}</p>
                          <p className="text-[11px] text-slate-500 truncate">{job.role}</p>
                        </div>
                        {app.referralName && (
                          <p className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                            Ref: {app.referralName}
                          </p>
                        )}
                        {app.notes && (
                          <p className="text-[10px] text-slate-500 line-clamp-2">{app.notes}</p>
                        )}
                        <select
                          value={app.stage}
                          onChange={(e) =>
                            void updateApplicationStage(job.id, e.target.value as ApplicationStage)
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-[10px] font-medium"
                        >
                          {KANBAN_STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              Move → {st.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                  {items.length === 0 && (
                    <p className="text-[11px] text-slate-400 text-center py-6">
                      Empty stage
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Cold-DM Template Modal */}
      {dmJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Send className="h-4 w-4 text-indigo-600" /> Cold-DM Referral Template
                </h2>
                <p className="text-xs text-slate-500">
                  Auto-filled with your merged PR ({topPrRepo}) & public portfolio link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDmJob(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {(["linkedin", "email", "x"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setDmChannel(ch)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition",
                    dmChannel === ch
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  )}
                >
                  {ch === "x" ? "X / Twitter" : ch}
                </button>
              ))}
              <input
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Recipient name (optional)"
                className="flex-1 min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
              />
            </div>

            <textarea
              readOnly
              value={dmText}
              rows={9}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs leading-relaxed font-mono outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDmJob(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void copyDm()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied & Moved to Referral Sent" : "Copy & Track Referral"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
