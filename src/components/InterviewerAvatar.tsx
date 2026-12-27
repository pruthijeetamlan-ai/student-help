"use client";

import React from "react";
import { cn } from "@/lib/utils";
import type { InterviewerState } from "@/lib/voice/pipeline";

/**
 * Realistic, minimalist animated video-call interviewer avatar.
 * Shows distinct listening, thinking, and speaking states with eye blink + lip-sync pulse.
 */
export function InterviewerAvatar({
  state,
  name = "Ananya",
  role = "Staff Engineer • Interviewer",
}: {
  state: InterviewerState;
  name?: string;
  role?: string;
}) {
  const isSpeaking = state === "speaking";
  const isListening = state === "listening";
  const isThinking = state === "thinking";

  return (
    <div className="flex flex-col items-center justify-center space-y-3">
      <div
        className={cn(
          "relative flex items-center justify-center rounded-full p-1.5 transition-all duration-300",
          isSpeaking && "ring-4 ring-violet-500/60 shadow-[0_0_40px_rgba(139,92,246,0.45)]",
          isListening && "ring-4 ring-emerald-500/60 shadow-[0_0_40px_rgba(16,185,129,0.4)]",
          isThinking && "ring-4 ring-amber-400/60 shadow-[0_0_32px_rgba(251,191,36,0.35)]",
          state === "idle" && "ring-2 ring-slate-700"
        )}
      >
        {(isSpeaking || isListening) && (
          <div
            className={cn(
              "absolute inset-0 rounded-full animate-pulse-ring",
              isSpeaking ? "bg-violet-500/35" : "bg-emerald-500/35"
            )}
          />
        )}

        <div className="relative h-32 w-32 sm:h-36 sm:w-36 rounded-full overflow-hidden bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 border border-white/10">
          <svg
            viewBox="0 0 160 160"
            className="h-full w-full"
            role="img"
            aria-label={`${name} AI interviewer avatar`}
          >
            {/* Subtle office glow */}
            <defs>
              <radialGradient id="bgGlow" cx="50%" cy="35%" r="65%">
                <stop offset="0%" stopColor={isSpeaking ? "#4c1d95" : isListening ? "#064e3b" : "#1e293b"} />
                <stop offset="100%" stopColor="#0f172a" />
              </radialGradient>
            </defs>
            <rect width="160" height="160" fill="url(#bgGlow)" />

            {/* Shoulders / blazer */}
            <path
              d="M28 160 C34 122, 54 114, 80 114 C106 114, 126 122, 132 160 Z"
              fill="#334155"
            />
            <path d="M65 114 L80 138 L95 114 Z" fill="#e2e8f0" />

            {/* Hair back */}
            <path
              d="M44 74 C42 40, 118 40, 116 74 C118 98, 114 116, 108 122 L52 122 C46 116, 42 98, 44 74 Z"
              fill="#1e1b24"
            />

            {/* Neck */}
            <rect x="70" y="96" width="20" height="24" rx="8" fill="#d9a07e" />

            {/* Face */}
            <ellipse cx="80" cy="74" rx="28" ry="33" fill="#e8b896" />

            {/* Hair sweep front */}
            <path
              d="M52 66 C56 44, 106 42, 108 66 C98 52, 68 50, 52 66 Z"
              fill="#1e1b24"
            />

            {/* Subtle headset mic */}
            <path
              d="M51 74 C48 50, 112 50, 109 74"
              fill="none"
              stroke="#64748b"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <rect x="46" y="70" width="8" height="16" rx="4" fill="#475569" />
            <rect x="106" y="70" width="8" height="16" rx="4" fill="#475569" />
            <path
              d="M50 84 Q56 96, 70 96"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="71" cy="96" r="2.8" fill={isListening ? "#34d399" : "#a78bfa"} />

            {/* Brows */}
            <path d="M64 65 Q70 62 74 65" fill="none" stroke="#2d201a" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M86 65 Q90 62 96 65" fill="none" stroke="#2d201a" strokeWidth="2.2" strokeLinecap="round" />

            {/* Eyes */}
            <circle cx="69" cy="73" r="3" fill="#1e1b24">
              {isThinking && (
                <animate attributeName="cy" values="73;71;73" dur="2.2s" repeatCount="indefinite" />
              )}
            </circle>
            <circle cx="91" cy="73" r="3" fill="#1e1b24">
              {isThinking && (
                <animate attributeName="cy" values="73;71;73" dur="2.2s" repeatCount="indefinite" />
              )}
            </circle>
            <circle cx="70" cy="72" r="0.9" fill="#ffffff" />
            <circle cx="92" cy="72" r="0.9" fill="#ffffff" />

            {/* Gentle smile / speaking mouth */}
            {isSpeaking ? (
              <ellipse cx="80" cy="92" rx="7" ry="4.5" fill="#8b3f44">
                <animate attributeName="ry" values="2;5.5;2.5;4.5;2" dur="0.55s" repeatCount="indefinite" />
                <animate attributeName="rx" values="6;8;6.5;7.5;6" dur="0.55s" repeatCount="indefinite" />
              </ellipse>
            ) : isListening ? (
              <path
                d="M72 91 Q80 96 88 91"
                fill="none"
                stroke="#8b3f44"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M73 91 Q80 95 87 91"
                fill="none"
                stroke="#8b3f44"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            )}
          </svg>
        </div>

        {/* Live status badge */}
        <span
          className={cn(
            "absolute -bottom-1 right-2 rounded-full border border-slate-950 px-2 py-0.5 text-[10px] font-bold shadow",
            isSpeaking && "bg-violet-500 text-white",
            isListening && "bg-emerald-500 text-slate-950",
            isThinking && "bg-amber-400 text-slate-950",
            state === "idle" && "bg-slate-700 text-slate-200"
          )}
        >
          {isSpeaking ? "Speaking" : isListening ? "Listening" : isThinking ? "Thinking…" : "Live"}
        </span>
      </div>

      <div className="text-center">
        <p className="text-sm font-bold text-white">{name}</p>
        <p className="text-[11px] text-slate-400">{role}</p>
      </div>
    </div>
  );
}
