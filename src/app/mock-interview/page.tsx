"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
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
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { InterviewerAvatar } from "@/components/InterviewerAvatar";
import {
  buildDomainSession,
  type DomainQuestion,
  INTERVIEW_DOMAINS,
  type InterviewDomain,
} from "@/lib/domain-questions";
import { buildGroundedQuestion } from "@/lib/jd-grounding";
import { getOfflineDb } from "@/lib/offline/db";
import { enqueueSyncMutation } from "@/lib/offline/sync-manager";
import type {
  CandidateLevel,
  DifficultyTier,
  InterviewTurn,
  InterviewVerdict,
  MockInterviewRecord,
  ParsedJDSchema,
  RubricEvaluationItem,
} from "@/lib/types";
import { cn, makeEventId, nowMs } from "@/lib/utils";
import { type InterviewerState, VoicePipelineController } from "@/lib/voice/pipeline";

function MockInterviewInner() {
  const searchParams = useSearchParams();
  const { jobs, user } = useApp();

  const hasJobParam = Boolean(searchParams.get("jobId"));
  const [sourceMode, setSourceMode] = useState<"domain" | "job" | "paste">(
    hasJobParam ? "job" : "domain"
  );
  const [selectedDomain, setSelectedDomain] = useState<InterviewDomain>("AI / ML");
  const [selectedJobId, setSelectedJobId] = useState(
    searchParams.get("jobId") ?? jobs[0]?.id ?? "job_razorpay_sde"
  );
  const [pastedJd, setPastedJd] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyTier>("MEDIUM");
  const [parsedJd, setParsedJd] = useState<ParsedJDSchema | null>(null);
  const [domainQuestions, setDomainQuestions] = useState<DomainQuestion[]>([]);
  const [showJson, setShowJson] = useState(false);

  // Voice selection for natural interviewer tone
  const [voices, setVoices] = useState<Array<{ name: string; lang: string }>>([]);
  const [selectedVoice, setSelectedVoice] = useState<string>("");

  // Live session state
  const [phase, setPhase] = useState<"setup" | "live" | "scorecard">("setup");
  const [avatarState, setAvatarState] = useState<InterviewerState>("idle");
  const [qIndex, setQIndex] = useState(0);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [currentHint, setCurrentHint] = useState("");
  const [currentExplanation, setCurrentExplanation] = useState("");
  const [detectedLevel, setDetectedLevel] = useState<CandidateLevel>("Beginner");
  const [showHint, setShowHint] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [hintUsedForCurrent, setHintUsedForCurrent] = useState(false);
  const [liveCaption, setLiveCaption] = useState("");
  const [typedAnswer, setTypedAnswer] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Scorecard & offline archive (scoped per user)
  const [scorecard, setScorecard] = useState<MockInterviewRecord | null>(null);
  const [pastSessions, setPastSessions] = useState<MockInterviewRecord[]>([]);

  const pipelineRef = useRef<VoicePipelineController | null>(null);
  const startMsRef = useRef<number>(0);

  // Load natural voices list once browser voices populate
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const syncVoices = () => {
      const list = VoicePipelineController.getNaturalVoices().map((v) => ({
        name: v.name,
        lang: v.lang,
      }));
      setVoices(list);
      if (list.length > 0) {
        setSelectedVoice((prev) => prev || list[0].name);
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener("voiceschanged", syncVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", syncVoices);
  }, []);

  // Load per-user saved transcripts from IndexedDB
  useEffect(() => {
    const db = getOfflineDb();
    if (!db) return;
    db.interviewTranscripts
      .orderBy("createdAt")
      .reverse()
      .toArray()
      .then((rows) => {
        const filtered = rows.filter((r) => !r.userId || r.userId === user.id);
        setPastSessions(filtered);
      });
  }, [user.id]);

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

  const speakNatural = (text: string) => {
    ensurePipeline().speak(text, "en-IN", undefined, selectedVoice || undefined);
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
    setVoiceNotice(null);
    let activeJd: ParsedJDSchema | null = null;
    let activeDomainQs: DomainQuestion[] = [];

    if (sourceMode === "domain") {
      // Fresh shuffled questions every session!
      const session = buildDomainSession(selectedDomain, 4);
      activeJd = session.schema;
      activeDomainQs = session.questions;
      setParsedJd(activeJd);
      setDomainQuestions(activeDomainQs);
    } else {
      activeJd = parsedJd;
      if (!activeJd) {
        setLoading(true);
        try {
          const res = await fetch("/api/mock-interview/parse-jd", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              sourceMode === "job" ? { jobId: selectedJobId } : { rawText: pastedJd }
            ),
          });
          const data = (await res.json()) as { parsedJd?: ParsedJDSchema; error?: string };
          if (!data.parsedJd) {
            setVoiceNotice(data.error ?? "Parse a JD first, or switch to Domain Practice.");
            return;
          }
          activeJd = data.parsedJd;
          setParsedJd(activeJd);
        } finally {
          setLoading(false);
        }
      }
      setDomainQuestions([]);
    }

    startMsRef.current = nowMs();
    setElapsedSec(0);
    setQIndex(0);
    setShowHint(false);
    setShowExplanation(false);
    setHintUsedForCurrent(false);
    setDetectedLevel(difficulty === "SIMPLE" ? "Beginner" : "Intermediate");
    setTypedAnswer("");
    setLiveCaption("");

    let openingText = "";
    let hintText = "";
    let expText = "";
    let reqId = "REQ-1";

    if (activeDomainQs.length > 0) {
      const dq = activeDomainQs[0];
      openingText = `Hi! I'm Ananya. Let's run a relaxed ${selectedDomain} mock interview — I'll adapt hints as we go. First question: ${dq.prompt}`;
      hintText = dq.hint;
      expText = dq.beginnerExplanation;
      reqId = activeJd.requirements[0].id;
    } else {
      const firstReq = activeJd.requirements[0];
      const q = buildGroundedQuestion(firstReq, activeJd, difficulty, 0);
      openingText = q.text;
      hintText = q.hint;
      expText = `Focus on ${firstReq.label}: explain what problem it solves, give one real example from your code, and mention how you tested it.`;
      reqId = q.requirementId;
    }

    const aiTurn: InterviewTurn = {
      id: makeEventId("ai"),
      speaker: "AI",
      text: openingText,
      requirementId: reqId,
      explanation: expText,
      timestampMs: 0,
    };

    setTurns([aiTurn]);
    setCurrentHint(hintText);
    setCurrentExplanation(expText);
    setPhase("live");
    speakNatural(openingText);
  };

  const detectQuickLevel = (text: string): CandidateLevel => {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const lower = text.toLowerCase();
    const deepTerms = [
      "latency",
      "p99",
      "index",
      "trade-off",
      "tradeoff",
      "idempotent",
      "hnsw",
      "leakage",
      "retry",
      "queue",
      "cache",
      "security",
      "scale",
      "benchmark",
      "explain analyze",
    ];
    const hits = deepTerms.filter((t) => lower.includes(t)).length;
    if (words >= 38 && hits >= 2) return "Advanced";
    if (words >= 18 || hits >= 1) return "Intermediate";
    return "Beginner";
  };

  const submitAnswer = async () => {
    if (!parsedJd || !typedAnswer.trim()) return;
    const pipe = ensurePipeline();
    pipe.stopListening();
    pipe.stopSpeaking();

    const answerText = typedAnswer.trim();
    const nextLevel = detectQuickLevel(answerText);
    setDetectedLevel(nextLevel);

    const currentReq = parsedJd.requirements[qIndex % parsedJd.requirements.length];
    const userTurn: InterviewTurn = {
      id: makeEventId("cand"),
      speaker: "CANDIDATE",
      text: answerText,
      requirementId: currentReq.id,
      hintUsed: hintUsedForCurrent,
      timestampMs: nowMs() - startMsRef.current,
    };

    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setTypedAnswer("");
    setLiveCaption("");
    setShowHint(false);
    setShowExplanation(false);
    setHintUsedForCurrent(false);

    const maxQuestions =
      domainQuestions.length > 0
        ? domainQuestions.length
        : Math.min(4, parsedJd.requirements.length);

    if (qIndex + 1 >= maxQuestions) {
      await finishInterview(nextTurns);
      return;
    }

    setAvatarState("thinking");
    const nextIdx = qIndex + 1;
    setQIndex(nextIdx);

    const leadIn =
      nextLevel === "Beginner"
        ? "Good start — I'll keep a beginner tip ready if you want one. Next: "
        : nextLevel === "Advanced"
          ? "Solid depth there! Let's go deeper: "
          : "Nice explanation. Moving on: ";

    let nextPrompt = "";
    let nextHint = "";
    let nextExp = "";
    let nextReqId = parsedJd.requirements[nextIdx].id;

    if (domainQuestions.length > 0) {
      const dq = domainQuestions[nextIdx];
      nextPrompt = `${leadIn}${dq.prompt}`;
      nextHint = dq.hint;
      nextExp = dq.beginnerExplanation;
    } else {
      const nextReq = parsedJd.requirements[nextIdx];
      const nextQ = buildGroundedQuestion(nextReq, parsedJd, difficulty, nextIdx);
      nextPrompt = `${leadIn}${nextQ.text}`;
      nextHint = nextQ.hint;
      nextExp = `Explain ${nextReq.label} with a real project example, key trade-offs, and how you checked correctness.`;
      nextReqId = nextQ.requirementId;
    }

    setTimeout(() => {
      const aiTurn: InterviewTurn = {
        id: makeEventId("ai"),
        speaker: "AI",
        text: nextPrompt,
        requirementId: nextReqId,
        explanation: nextExp,
        timestampMs: nowMs() - startMsRef.current,
      };
      setTurns((prev) => [...prev, aiTurn]);
      setCurrentHint(nextHint);
      setCurrentExplanation(nextExp);
      // Automatically show friendly explanation toggle hint when Beginner is detected
      if (nextLevel === "Beginner") setShowExplanation(true);
      speakNatural(nextPrompt);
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
        detectedLevel?: CandidateLevel;
        verdict?: InterviewVerdict;
        verdictReasons?: string[];
        whatToLearnNext?: string[];
        rubric: RubricEvaluationItem[];
        roadmapGapIds: string[];
        summary: string;
      };

      const record: MockInterviewRecord = {
        id: makeEventId("mock"),
        userId: user.id,
        mode: sourceMode === "domain" ? "DOMAIN" : "JD",
        domain: sourceMode === "domain" ? selectedDomain : undefined,
        jobId: sourceMode === "job" ? selectedJobId : undefined,
        difficulty,
        detectedLevel: evalData.detectedLevel ?? detectedLevel,
        verdict: evalData.verdict ?? (evalData.overallScore >= 70 ? "SELECTED" : "REJECTED"),
        verdictReasons: evalData.verdictReasons ?? [],
        whatToLearnNext: evalData.whatToLearnNext ?? [],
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

      const db = getOfflineDb();
      if (db) await db.interviewTranscripts.put(record);
      await enqueueSyncMutation("INTERVIEW_SAVE", {
        id: record.id,
        userId: user.id,
        overallScore: record.overallScore,
        verdict: record.verdict,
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
            Practice by domain (no JD required) or attach a job description. Realistic voice interviewer adapts hints, detects your level, and ends with a Selected/Rejected verdict.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> JD Optional • Fresh Questions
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
                onClick={() => setSourceMode("domain")}
                className={cn(
                  "rounded-xl px-4 py-2 text-xs font-bold transition",
                  sourceMode === "domain"
                    ? "bg-violet-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                )}
              >
                Domain Only (No JD)
              </button>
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

            {sourceMode === "domain" ? (
              <div className="space-y-2.5">
                <label className="text-xs font-semibold">Pick a Domain to Practice</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {INTERVIEW_DOMAINS.map((dom) => (
                    <button
                      key={dom}
                      type="button"
                      onClick={() => setSelectedDomain(dom)}
                      className={cn(
                        "rounded-xl border px-3 py-2.5 text-xs font-bold text-left transition",
                        selectedDomain === dom
                          ? "border-violet-600 bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300"
                          : "border-slate-200 dark:border-slate-800 hover:border-violet-400"
                      )}
                    >
                      {dom}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Questions are reshuffled every time you start — beginner explanations and hints adapt automatically as your level is detected.
                </p>
              </div>
            ) : sourceMode === "job" ? (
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

            {/* Difficulty & Voice Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold">Difficulty Bar</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ["SIMPLE", "Simple"],
                      ["MEDIUM", "Medium"],
                      ["HIGH", "High"],
                    ] as const
                  ).map(([tier, label]) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setDifficulty(tier)}
                      className={cn(
                        "rounded-xl border py-2 text-xs font-bold transition",
                        difficulty === tier
                          ? "border-violet-600 bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300"
                          : "border-slate-200 dark:border-slate-800 hover:border-violet-400"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold">Interviewer Voice</label>
                <select
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                >
                  {voices.length === 0 ? (
                    <option value="">Default Browser Voice</option>
                  ) : (
                    voices.slice(0, 12).map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              {sourceMode !== "domain" && (
                <button
                  type="button"
                  onClick={() => void handleParseJd()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold hover:border-indigo-400"
                >
                  <FileJson className="h-4 w-4 text-indigo-500" />
                  {loading ? "Parsing…" : "Preview JD Schema"}
                </button>
              )}
              <button
                type="button"
                onClick={() => void startInterview()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 shadow-sm"
              >
                <Mic className="h-4 w-4" /> Join Voice Interview
              </button>
            </div>

            {sourceMode !== "domain" && parsedJd && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      JD Schema Locked ({parsedJd.groundingHash})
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
                    {showJson ? "Hide JSON" : "View JSON"}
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

          {/* Saved Transcript Archive */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm h-fit">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" /> Past Transcripts ({pastSessions.length})
            </h3>
            {pastSessions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Completed interviews are saved per account in IndexedDB so you can review verdicts offline.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pastSessions.slice(0, 6).map((s) => (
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
                      <span className="truncate">{s.domain ?? s.parsedJd.company}</span>
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[9px] font-bold",
                          s.verdict === "SELECTED"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                        )}
                      >
                        {s.verdict ?? `${s.overallScore}%`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{s.parsedJd.role}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {s.detectedLevel ?? s.difficulty} • {s.overallScore}% • {fmtTime(s.durationSeconds)}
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
          <div className="lg:col-span-2 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 space-y-5 shadow-xl">
            {/* Top meeting bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded-full bg-violet-500/20 border border-violet-400/40 px-2.5 py-0.5 font-semibold text-violet-200">
                  Level: {detectedLevel}
                </span>
                <span className="text-slate-300 truncate">
                  {sourceMode === "domain" ? selectedDomain : `${parsedJd.company} • ${parsedJd.role}`}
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
                  <Square className="h-3 w-3 fill-current" /> End & Verdict
                </button>
              </div>
            </div>

            {/* Realistic Interviewer Avatar + Live Waveform */}
            <div className="py-3 flex flex-col items-center space-y-3">
              <InterviewerAvatar state={avatarState} />
              <div className="flex items-center justify-center gap-1 h-5">
                {[0.1, 0.25, 0.05, 0.35, 0.15, 0.3, 0.08, 0.22, 0.18].map((delay, i) => (
                  <span
                    key={i}
                    className={cn(
                      "w-1.5 rounded-full transition-all",
                      avatarState === "listening"
                        ? "h-5 bg-emerald-400 animate-wave-bar"
                        : avatarState === "speaking"
                          ? "h-5 bg-violet-400 animate-wave-bar"
                          : "h-1 bg-slate-700"
                    )}
                    style={{ animationDelay: `${delay}s` }}
                  />
                ))}
              </div>
            </div>

            {/* Live Caption */}
            {latestAiTurn && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-indigo-300">
                    <Sparkles className="h-3 w-3" /> Q{qIndex + 1} /{" "}
                    {domainQuestions.length > 0
                      ? domainQuestions.length
                      : Math.min(4, parsedJd.requirements.length)}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakNatural(latestAiTurn.text)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Replay Voice
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-slate-100">{latestAiTurn.text}</p>
                {liveCaption && (
                  <p className="text-xs text-emerald-300 italic pt-1">
                    You: “{liveCaption}”
                  </p>
                )}
              </div>
            )}

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2">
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
              >
                <Hand className="h-4 w-4" /> Interrupt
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

              <button
                type="button"
                onClick={() => setShowExplanation((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-slate-700 px-4 py-2.5 text-xs font-semibold hover:border-emerald-400"
              >
                <BookOpen className="h-4 w-4 text-emerald-400" /> Explain Concept
              </button>
            </div>

            {showHint && currentHint && (
              <div className="rounded-xl bg-amber-950/50 border border-amber-700/60 px-3.5 py-2.5 text-xs text-amber-200">
                <strong>Hint:</strong> {currentHint}
              </div>
            )}

            {showExplanation && currentExplanation && (
              <div className="rounded-xl bg-emerald-950/50 border border-emerald-700/60 px-3.5 py-2.5 text-xs text-emerald-200">
                <strong>Beginner Explanation:</strong> {currentExplanation}
              </div>
            )}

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
                placeholder="Speak using mic OR type your answer here…"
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

          {/* Checklist Sidebar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit shadow-sm">
            <h3 className="text-sm font-bold">Interview Topics</h3>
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

      {/* SCORECARD & VERDICT PHASE */}
      {phase === "scorecard" && scorecard && (
        <div className="space-y-5">
          <div
            className={cn(
              "rounded-3xl border p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4",
              scorecard.verdict === "SELECTED"
                ? "border-emerald-300 dark:border-emerald-800 bg-gradient-to-br from-emerald-50 via-white to-indigo-50/40 dark:from-emerald-950/40 dark:via-slate-900 dark:to-indigo-950/20"
                : "border-rose-300 dark:border-rose-900 bg-gradient-to-br from-rose-50 via-white to-amber-50/40 dark:from-rose-950/30 dark:via-slate-900 dark:to-amber-950/20"
            )}
          >
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold tracking-wide shadow-sm bg-white dark:bg-slate-950 border">
                {scorecard.verdict === "SELECTED" ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-700 dark:text-emerald-300">SELECTED</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-rose-600" />
                    <span className="text-rose-700 dark:text-rose-300">REJECTED</span>
                  </>
                )}
                <span className="text-slate-400">•</span>
                <span className="text-slate-600 dark:text-slate-300">
                  Detected: {scorecard.detectedLevel ?? "Intermediate"}
                </span>
              </div>
              <h2 className="text-xl font-bold">{scorecard.parsedJd.role}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl">
                {scorecard.summary}
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <div className="text-center">
                <p
                  className={cn(
                    "text-4xl font-bold",
                    scorecard.verdict === "SELECTED" ? "text-emerald-600" : "text-rose-600"
                  )}
                >
                  {scorecard.overallScore}%
                </p>
                <p className="text-[11px] text-slate-500">
                  {scorecard.difficulty} • {fmtTime(scorecard.durationSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPhase("setup");
                  setScorecard(null);
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Retake Fresh
              </button>
            </div>
          </div>

          {/* Reasons & What to Learn Next */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 shadow-sm">
              <h3 className="text-sm font-bold">Why this verdict?</h3>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {(scorecard.verdictReasons ?? [scorecard.summary]).map((reason, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 shadow-sm">
              <h3 className="text-sm font-bold">What to learn next</h3>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {(scorecard.whatToLearnNext ?? []).map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <ArrowRight className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/roadmaps"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline pt-1"
              >
                Open /roadmaps to track these gaps <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Per-topic rubric */}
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
                      item.score >= 72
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
                    {t.speaker === "AI" ? "Ananya (AI)" : "You"}:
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
