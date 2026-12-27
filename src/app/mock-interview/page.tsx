"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  FileJson,
  Hand,
  History,
  Lightbulb,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { buildGroundedQuestion } from "@/lib/jd-grounding";
import { getOfflineDb } from "@/lib/offline/db";
import { enqueueSyncMutation } from "@/lib/offline/sync-manager";
import type {
  DifficultyTier,
  InterviewTurn,
  MockInterviewRecord,
  ParsedJDSchema,
  RubricEvaluationItem,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { type InterviewerState, VoicePipelineController } from "@/lib/voice/pipeline";

function MockInterviewInner() {
  const searchParams = useSearchParams();
  const { jobs } = useApp();

  const [sourceMode, setSourceMode] = useState<"job" | "paste">("job");
  const [selectedJobId, setSelectedJobId] = useState(
    searchParams.get("jobId") ?? jobs[0]?.id ?? "job_razorpay_sde"
  );
  const [pastedJd, setPastedJd] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyTier>("MEDIUM");
  const [parsedJd, setParsedJd] = useState<ParsedJDSchema | null>(null);
  const [showJson, setShowJson] = useState(false);

  // Live session state
  const [phase, setPhase] = useState<"setup" | "live" | "scorecard">("setup");
  const [avatarState, setAvatarState] = useState<InterviewerState>("idle");
  const [qIndex, setQIndex] = useState(0);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [currentHint, setCurrentHint] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [hintUsedForCurrent, setHintUsedForCurrent] = useState(false);
  const [liveCaption, setLiveCaption] = useState("");
  const [typedAnswer, setTypedAnswer] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Scorecard & offline archive
  const [scorecard, setScorecard] = useState<MockInterviewRecord | null>(null);
  const [pastSessions, setPastSessions] = useState<MockInterviewRecord[]>([]);

  const pipelineRef = useRef<VoicePipelineController | null>(null);
  const startMsRef = useRef<number>(0);

  useEffect(() => {
    const db = getOfflineDb();
    if (!db) return;
    db.interviewTranscripts
      .orderBy("createdAt")
      .reverse()
      .toArray()
      .then((rows) => setPastSessions(rows));
  }, []);

  useEffect(() => {
    const jid = searchParams.get("jobId");
    if (jid) {
      setSourceMode("job");
      setSelectedJobId(jid);
    }
  }, [searchParams]);

  // Session timer
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // Cleanup voice on unmount
  useEffect(() => {
    return () => {
      pipelineRef.current?.bargeIn();
    };
  }, []);

  const ensurePipeline = () => {
    if (!pipelineRef.current) {
      pipelineRef.current = new VoicePipelineController({
        wsUrl: process.env.NEXT_PUBLIC_VOICE_WS_URL,
        language: "en-IN",
        onStateChange: (st) => setAvatarState(st),
        onInterimTranscript: (txt) => setLiveCaption(txt),
        onFinalTranscript: (txt) => {
          setLiveCaption(txt);
          setTypedAnswer((prev) => (prev ? `${prev} ${txt}` : txt));
        },
        onError: (msg) => setVoiceNotice(msg),
      });
    }
    return pipelineRef.current;
  };

  const handleParseJd = async () => {
    setLoading(true);
    setVoiceNotice(null);
    try {
      const res = await fetch("/api/mock-interview/parse-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          sourceMode === "job" ? { jobId: selectedJobId } : { rawText: pastedJd }
        ),
      });
      const data = (await res.json()) as { parsedJd?: ParsedJDSchema; error?: string };
      if (!res.ok || !data.parsedJd) {
        setVoiceNotice(data.error ?? "Could not parse Job Description.");
        return;
      }
      setParsedJd(data.parsedJd);
    } catch {
      setVoiceNotice("Network error while parsing JD.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setSourceMode("paste");
    setPastedJd(text.slice(0, 6000));
  };

  const startInterview = async () => {
    let activeJd = parsedJd;
    if (!activeJd) {
      setLoading(true);
      const res = await fetch("/api/mock-interview/parse-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          sourceMode === "job" ? { jobId: selectedJobId } : { rawText: pastedJd }
        ),
      });
      const data = (await res.json()) as { parsedJd?: ParsedJDSchema; error?: string };
      setLoading(false);
      if (!data.parsedJd) {
        setVoiceNotice(data.error ?? "Parse a JD first.");
        return;
      }
      activeJd = data.parsedJd;
      setParsedJd(activeJd);
    }

    startMsRef.current = Date.now();
    setElapsedSec(0);
    setQIndex(0);
    setShowHint(false);
    setHintUsedForCurrent(false);
    setTypedAnswer("");
    setLiveCaption("");

    const firstReq = activeJd.requirements[0];
    const q = buildGroundedQuestion(firstReq, activeJd, difficulty, 0);
    const aiTurn: InterviewTurn = {
      id: `ai_0`,
      speaker: "AI",
      text: q.text,
      requirementId: q.requirementId,
      timestampMs: 0,
    };

    setTurns([aiTurn]);
    setCurrentHint(q.hint);
    setPhase("live");

    const pipe = ensurePipeline();
    pipe.speak(q.text);
  };

  const submitAnswer = async () => {
    if (!parsedJd || !typedAnswer.trim()) return;
    const pipe = ensurePipeline();
    pipe.stopListening();
    pipe.stopSpeaking();

    const currentReq = parsedJd.requirements[qIndex % parsedJd.requirements.length];
    const userTurn: InterviewTurn = {
      id: `cand_${Date.now()}`,
      speaker: "CANDIDATE",
      text: typedAnswer.trim(),
      requirementId: currentReq.id,
      hintUsed: hintUsedForCurrent,
      timestampMs: Date.now() - startMsRef.current,
    };

    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setTypedAnswer("");
    setLiveCaption("");
    setShowHint(false);
    setHintUsedForCurrent(false);

    const maxQuestions = Math.min(4, parsedJd.requirements.length);
    if (qIndex + 1 >= maxQuestions) {
      await finishInterview(nextTurns);
      return;
    }

    setAvatarState("thinking");
    const nextIdx = qIndex + 1;
    setQIndex(nextIdx);
    const nextReq = parsedJd.requirements[nextIdx];
    const nextQ = buildGroundedQuestion(nextReq, parsedJd, difficulty, nextIdx);

    setTimeout(() => {
      const aiTurn: InterviewTurn = {
        id: `ai_${nextIdx}_${Date.now()}`,
        speaker: "AI",
        text: nextQ.text,
        requirementId: nextQ.requirementId,
        timestampMs: Date.now() - startMsRef.current,
      };
      setTurns((prev) => [...prev, aiTurn]);
      setCurrentHint(nextQ.hint);
      pipe.speak(nextQ.text);
    }, 650);
  };

  const finishInterview = async (finalTurns: InterviewTurn[]) => {
    if (!parsedJd) return;
    ensurePipeline().bargeIn();
    setLoading(true);
    try {
      const res = await fetch("/api/mock-interview/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parsedJd,
          difficulty,
          turns: finalTurns,
        }),
      });
      const evalData = (await res.json()) as {
        overallScore: number;
        rubric: RubricEvaluationItem[];
        roadmapGapIds: string[];
        summary: string;
      };

      const record: MockInterviewRecord = {
        id: `mock_${Date.now()}`,
        jobId: sourceMode === "job" ? selectedJobId : undefined,
        difficulty,
        parsedJd,
        durationSeconds: elapsedSec,
        turns: finalTurns,
        overallScore: evalData.overallScore,
        rubric: evalData.rubric,
        roadmapGapIds: evalData.roadmapGapIds,
        summary: evalData.summary,
        createdAt: new Date().toISOString(),
      };

      setScorecard(record);
      setPastSessions((prev) => [record, ...prev]);
      setPhase("scorecard");

      // Persist offline in Dexie.js + queue background sync
      const db = getOfflineDb();
      if (db) await db.interviewTranscripts.put(record);
      await enqueueSyncMutation("INTERVIEW_SAVE", {
        id: record.id,
        overallScore: record.overallScore,
        roadmapGapIds: record.roadmapGapIds,
      });
    } catch {
      setVoiceNotice("Could not evaluate session right now.");
    } finally {
      setLoading(false);
    }
  };

  const toggleMic = () => {
    const pipe = ensurePipeline();
    if (avatarState === "listening") pipe.stopListening();
    else pipe.startListening();
  };

  const handleBargeIn = () => {
    const pipe = ensurePipeline();
    pipe.bargeIn();
    pipe.startListening();
  };

  const fmtTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const latestAiTurn = [...turns].reverse().find((t) => t.speaker === "AI");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Mic className="h-6 w-6 text-violet-600" />
            AI Mock Interview Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Anti-hallucination JD-grounded voice interview: every question & rubric item maps strictly to an extracted <code className="font-mono">[REQ-X]</code> requirement.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Strict JSON Schema Grounding
        </span>
      </div>

      {voiceNotice && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" /> {voiceNotice}
        </div>
      )}

      {/* SETUP PHASE */}
      {phase === "setup" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSourceMode("job")}
                className={cn(
                  "rounded-xl px-4 py-2 text-xs font-bold transition",
                  sourceMode === "job"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                )}
              >
                Pick from /jobs
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("paste")}
                className={cn(
                  "rounded-xl px-4 py-2 text-xs font-bold transition",
                  sourceMode === "paste"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                )}
              >
                Paste / Upload JD
              </button>
            </div>

            {sourceMode === "job" ? (
              <div className="space-y-2">
                <label className="text-xs font-semibold">Select Verified Internship Listing</label>
                <select
                  value={selectedJobId}
                  onChange={(e) => {
                    setSelectedJobId(e.target.value);
                    setParsedJd(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                >
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.company} — {j.role} ({j.track})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold">Paste Job Description text</label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-indigo-600 hover:underline">
                    <Upload className="h-3.5 w-3.5" /> Upload .txt / .md
                    <input type="file" accept=".txt,.md" className="hidden" onChange={(e) => void handleFileUpload(e)} />
                  </label>
                </div>
                <textarea
                  value={pastedJd}
                  onChange={(e) => {
                    setPastedJd(e.target.value);
                    setParsedJd(null);
                  }}
                  rows={6}
                  placeholder="Role: Backend Intern&#10;Company: Acme DevTools&#10;Requirements: TypeScript, PostgreSQL, Redis, Docker, REST APIs..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono outline-none focus:border-indigo-500"
                />
              </div>
            )}

            {/* Difficulty Toggle */}
            <div className="space-y-2">
              <label className="text-xs font-semibold">Difficulty Tier (Controls Depth & Hinting)</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["SIMPLE", "Simple", "Foundational + hints open"],
                    ["MEDIUM", "Medium", "Trade-offs & debugging"],
                    ["HIGH", "High", "10x scale & internals"],
                  ] as const
                ).map(([tier, label, sub]) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setDifficulty(tier)}
                    className={cn(
                      "rounded-xl border p-3 text-left transition",
                      difficulty === tier
                        ? "border-violet-600 bg-violet-50 dark:bg-violet-950/50"
                        : "border-slate-200 dark:border-slate-800 hover:border-violet-400"
                    )}
                  >
                    <p className="text-xs font-bold">{label}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{sub}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleParseJd()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold hover:border-indigo-400"
              >
                <FileJson className="h-4 w-4 text-indigo-500" />
                {loading ? "Parsing…" : "Preview Grounded JD Schema"}
              </button>
              <button
                type="button"
                onClick={() => void startInterview()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 shadow-sm"
              >
                <Mic className="h-4 w-4" /> Start Voice Mock Interview
              </button>
            </div>

            {/* Grounded JD Preview */}
            {parsedJd && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      Grounded Schema Locked ({parsedJd.groundingHash})
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      {parsedJd.company} — {parsedJd.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowJson((v) => !v)}
                    className="text-[11px] font-semibold text-indigo-600 hover:underline"
                  >
                    {showJson ? "Hide JSON" : "View Strict JSON"}
                  </button>
                </div>

                {showJson ? (
                  <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3 text-[10px] overflow-x-auto max-h-60">
                    {JSON.stringify(parsedJd, null, 2)}
                  </pre>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedJd.requirements.map((r) => (
                      <span
                        key={r.id}
                        className="rounded-full bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[10px] font-semibold"
                      >
                        <code className="text-indigo-600 mr-1">{r.id}</code> {r.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Offline Transcript Archive */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm h-fit">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" /> Saved Transcripts (Offline)
            </h3>
            {pastSessions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Completed interviews are saved automatically to IndexedDB so you can review scorecards offline anytime.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pastSessions.slice(0, 5).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setScorecard(s);
                      setPhase("scorecard");
                    }}
                    className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:border-violet-400 transition"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="truncate">{s.parsedJd.company}</span>
                      <span className="text-violet-600">{s.overallScore}%</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{s.parsedJd.role}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {s.difficulty} • {fmtTime(s.durationSeconds)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE VOICE MEETING PHASE */}
      {phase === "live" && parsedJd && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 space-y-6 shadow-xl">
            {/* Top meeting bar */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-violet-500/20 border border-violet-400/40 px-2.5 py-0.5 font-semibold text-violet-200">
                  {difficulty}
                </span>
                <span className="text-slate-300 truncate">
                  {parsedJd.company} • {parsedJd.role}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1 font-mono text-emerald-300">
                  <Clock className="h-3.5 w-3.5" /> {fmtTime(elapsedSec)}
                </span>
                <button
                  type="button"
                  onClick={() => void finishInterview(turns)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1 font-semibold"
                >
                  <Square className="h-3 w-3 fill-current" /> End & Score
                </button>
              </div>
            </div>

            {/* Animated AI Interviewer Avatar + Waveform */}
            <div className="flex flex-col items-center justify-center py-6 space-y-4">
              <div className="relative flex items-center justify-center">
                {avatarState !== "idle" && (
                  <div
                    className={cn(
                      "absolute h-32 w-32 rounded-full animate-pulse-ring",
                      avatarState === "listening" && "bg-emerald-500/40",
                      avatarState === "speaking" && "bg-violet-500/40",
                      avatarState === "thinking" && "bg-amber-500/40"
                    )}
                  />
                )}
                <div
                  className={cn(
                    "relative h-24 w-24 rounded-full flex items-center justify-center border-2 shadow-2xl transition-colors",
                    avatarState === "listening" && "border-emerald-400 bg-emerald-950",
                    avatarState === "speaking" && "border-violet-400 bg-violet-950",
                    avatarState === "thinking" && "border-amber-400 bg-amber-950",
                    avatarState === "idle" && "border-slate-700 bg-slate-900"
                  )}
                >
                  <Bot className="h-11 w-11 text-white" />
                </div>
              </div>

              <div className="text-center space-y-1">
                <p className="text-xs font-bold uppercase tracking-widest text-slate-300">
                  {avatarState === "listening"
                    ? "Listening to you…"
                    : avatarState === "speaking"
                      ? "AI Interviewer Speaking"
                      : avatarState === "thinking"
                        ? "Evaluating against JD rubric…"
                        : "Ready for your answer"}
                </p>
                {/* Live Waveform */}
                <div className="flex items-center justify-center gap-1 h-7">
                  {[0.1, 0.25, 0.05, 0.35, 0.15, 0.3, 0.08, 0.22, 0.18].map((delay, i) => (
                    <span
                      key={i}
                      className={cn(
                        "w-1.5 rounded-full transition-all",
                        avatarState === "listening"
                          ? "h-6 bg-emerald-400 animate-wave-bar"
                          : avatarState === "speaking"
                            ? "h-6 bg-violet-400 animate-wave-bar"
                            : "h-1.5 bg-slate-700"
                      )}
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Live AI Caption */}
            {latestAiTurn && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-indigo-300">
                    <Sparkles className="h-3 w-3" /> Grounded to [{latestAiTurn.requirementId}]
                  </span>
                  <button
                    type="button"
                    onClick={() => ensurePipeline().speak(latestAiTurn.text)}
                    className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Replay Audio
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-slate-100">{latestAiTurn.text}</p>
                {liveCaption && (
                  <p className="text-xs text-emerald-300 italic pt-1">
                    Live Caption: “{liveCaption}”
                  </p>
                )}
              </div>
            )}

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={toggleMic}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition",
                  avatarState === "listening"
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-slate-800 text-white hover:bg-slate-700"
                )}
              >
                {avatarState === "listening" ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {avatarState === "listening" ? "Stop Mic" : "Speak Answer"}
              </button>

              <button
                type="button"
                onClick={handleBargeIn}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 px-4 py-2.5 text-xs font-bold hover:bg-amber-500/30"
                title="Interrupt AI immediately and start speaking"
              >
                <Hand className="h-4 w-4" /> Barge-In
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowHint((v) => !v);
                  setHintUsedForCurrent(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-slate-700 px-4 py-2.5 text-xs font-semibold hover:border-indigo-400"
              >
                <Lightbulb className="h-4 w-4 text-amber-400" /> Hint
              </button>
            </div>

            {showHint && currentHint && (
              <div className="rounded-xl bg-amber-950/50 border border-amber-700/60 px-3.5 py-2.5 text-xs text-amber-200">
                <strong>Hint (-8 rubric penalty):</strong> {currentHint}
              </div>
            )}

            {/* Typed fallback / review input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitAnswer();
              }}
              className="flex items-end gap-2"
            >
              <textarea
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                rows={2}
                placeholder="Speak via mic OR type your technical response here…"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={!typedAnswer.trim()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-40"
                aria-label="Submit answer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Grounding Sidebar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit shadow-sm">
            <h3 className="text-sm font-bold">Extracted JD Checklist</h3>
            <div className="space-y-2">
              {parsedJd.requirements.slice(0, 4).map((req, idx) => (
                <div
                  key={req.id}
                  className={cn(
                    "rounded-xl border p-2.5 text-xs transition",
                    idx === qIndex
                      ? "border-violet-500 bg-violet-50 dark:bg-violet-950/50"
                      : idx < qIndex
                        ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20"
                        : "border-slate-200 dark:border-slate-800"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-indigo-600">{req.id}</span>
                    {idx < qIndex && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                  </div>
                  <p className="mt-0.5 font-medium">{req.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SCORECARD PHASE */}
      {phase === "scorecard" && scorecard && (
        <div className="space-y-5">
          <div className="rounded-3xl border border-violet-200 dark:border-violet-900 bg-gradient-to-br from-white via-violet-50/40 to-emerald-50/40 dark:from-slate-900 dark:via-violet-950/30 dark:to-emerald-950/20 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-violet-600">
                JD-Grounded Rubric Scorecard • Saved Offline
              </p>
              <h2 className="text-xl font-bold">
                {scorecard.parsedJd.company} — {scorecard.parsedJd.role}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl">
                {scorecard.summary}
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <div className="text-center">
                <p className="text-4xl font-bold text-violet-600 dark:text-violet-400">
                  {scorecard.overallScore}%
                </p>
                <p className="text-[11px] text-slate-500">{scorecard.difficulty} • {fmtTime(scorecard.durationSeconds)}</p>
              </div>
              <button
                type="button"
                onClick={() => setPhase("setup")}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                New Mock
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scorecard.rubric.map((item) => (
              <div
                key={item.requirementId}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold text-indigo-600">{item.requirementId}</span>
                    <h3 className="text-sm font-bold">{item.label}</h3>
                  </div>
                  <span
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-bold",
                      item.score >= 75
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                        : item.score > 0
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                    )}
                  >
                    {item.score}%
                  </span>
                </div>
                <p className="text-[11px] italic text-slate-500">Evidence: {item.evidence}</p>
                <p className="text-xs text-slate-700 dark:text-slate-300">{item.feedback}</p>
                {item.linkedMilestoneId && (
                  <Link
                    href={`/roadmaps#${item.linkedMilestoneId}`}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline pt-1"
                  >
                    Close gap in /roadmaps: {item.linkedMilestoneTitle} <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-bold">Persisted Session Transcript</h3>
            <div className="space-y-2.5">
              {scorecard.turns.map((t) => (
                <div
                  key={t.id}
                  className={cn(
                    "rounded-xl px-3.5 py-2.5 text-xs leading-relaxed",
                    t.speaker === "AI"
                      ? "bg-slate-100 dark:bg-slate-800/80"
                      : "bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-900"
                  )}
                >
                  <span className="font-bold mr-2">
                    {t.speaker === "AI" ? `AI [${t.requirementId}]` : "You"}:
                  </span>
                  {t.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MockInterviewPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500 p-6">Loading AI Mock Interview Studio…</div>}>
      <MockInterviewInner />
    </Suspense>
  );
}
