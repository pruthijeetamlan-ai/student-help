"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Languages, Send, ShieldCheck, Sparkles, X, ArrowUpRight } from "lucide-react";
import { getOfflineDb } from "@/lib/offline/db";
import type { ChatLanguage, ChatMessage } from "@/lib/types";
import { cn, makeEventId } from "@/lib/utils";
import { useApp } from "./AppProvider";

const INITIAL_MESSAGE: ChatMessage = {
  id: "msg_welcome",
  role: "assistant",
  language: "auto",
  content:
    "Hey! Main tumhara ProofGrid AI mentor hoon — English ya Romanized Hinglish dono mein pooch sakte ho.\n\nTry: \"Razorpay internship deadline kya hai?\" or \"How is my GSoC roadmap progress?\"",
  citations: ["Anti-Hallucination Guardrail Active"],
  quickLinks: [
    { label: "Active Jobs", href: "/jobs" },
    { label: "Mock Interview", href: "/mock-interview" },
  ],
  createdAt: new Date().toISOString(),
};

export function ChatInterface({
  compact = false,
  onClose,
}: {
  compact?: boolean;
  onClose?: () => void;
}) {
  const { isOnline } = useApp();
  const [language, setLanguage] = useState<ChatLanguage>("auto");
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const db = getOfflineDb();
    if (!db) return;
    db.chatHistory.orderBy("createdAt").toArray().then((saved) => {
      if (saved.length > 0) setMessages(saved);
    });
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: makeEventId("u"),
      role: "user",
      language,
      content: text,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    const db = getOfflineDb();
    if (db) await db.chatHistory.put(userMsg);

    try {
      if (!isOnline) {
        const offlineMsg: ChatMessage = {
          id: makeEventId("a"),
          role: "assistant",
          language,
          content:
            language === "hi-en"
              ? "Abhi offline mode active hai — main deadline guess nahi karunga. Cached /jobs aur /roadmaps tabs seedhe kholo; internet aate hi main live check kar dunga!"
              : "You're currently offline — I won't guess live deadlines. Browse your cached /jobs, /roadmaps, and saved interview transcripts locally until you reconnect.",
          citations: ["Offline Guardrail • IndexedDB"],
          quickLinks: [
            { label: "Cached Jobs", href: "/jobs" },
            { label: "Roadmaps", href: "/roadmaps" },
          ],
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, offlineMsg]);
        if (db) await db.chatHistory.put(offlineMsg);
        return;
      }

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, language }),
      });
      const data = (await res.json()) as {
        reply: string;
        detectedLanguage: ChatLanguage;
        citations?: string[];
        quickLinks?: Array<{ label: string; href: string }>;
      };

      const aiMsg: ChatMessage = {
        id: makeEventId("a"),
        role: "assistant",
        language: data.detectedLanguage ?? language,
        content: data.reply,
        citations: data.citations,
        quickLinks: data.quickLinks,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (db) await db.chatHistory.put(aiMsg);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: makeEventId("err"),
          role: "assistant",
          language,
          content: "Network glitch — please retry in a moment. No unverified data shown.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    "Razorpay deadline kya hai?",
    "Google internship deadline?",
    "GSoC roadmap progress?",
    "Book Studio RAG concepts?",
  ];

  return (
    <div className={cn("flex flex-col bg-white dark:bg-slate-950", compact ? "h-full" : "h-[calc(100vh-11rem)] min-h-[520px] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden")}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3 bg-slate-50/80 dark:bg-slate-900/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-semibold truncate">ProofGrid Copilot</p>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" /> Grounded
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              English & Romanized Hinglish • No fake deadlines
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px]">
            {(
              [
                ["auto", "Auto"],
                ["en", "EN"],
                ["hi-en", "Hinglish"],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLanguage(code)}
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition",
                  language === code
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              aria-label="Close chat drawer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn("flex flex-col gap-1.5", msg.role === "user" ? "items-end" : "items-start")}
          >
            <div
              className={cn(
                "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line",
                msg.role === "user"
                  ? "bg-indigo-600 text-white rounded-br-md"
                  : "bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-bl-md border border-slate-200/70 dark:border-slate-800"
              )}
            >
              {msg.content}
            </div>
            {msg.citations && msg.citations.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-w-[88%]">
                {msg.citations.map((c, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <Sparkles className="h-2.5 w-2.5" /> {c}
                  </span>
                ))}
              </div>
            )}
            {msg.quickLinks && msg.quickLinks.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {msg.quickLinks.map((lnk) => (
                  <Link
                    key={lnk.href + lnk.label}
                    href={lnk.href}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition"
                  >
                    {lnk.label} <ArrowUpRight className="h-3 w-3" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Languages className="h-3.5 w-3.5 animate-pulse text-indigo-500" />
            Checking grounded jobs, roadmap & Book Studio RAG…
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-1.5 overflow-x-auto px-4 py-2 border-t border-slate-100 dark:border-slate-900">
        {quickPrompts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void sendMessage(p)}
            className="shrink-0 rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="flex items-center gap-2 border-t border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-950"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask in English or Hinglish (e.g. 'mera roadmap status kya hai?')…"
          className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 transition"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

export function FloatingChatDrawer() {
  const { chatDrawerOpen, setChatDrawerOpen } = useApp();

  return (
    <>
      {!chatDrawerOpen && (
        <button
          type="button"
          onClick={() => setChatDrawerOpen(true)}
          className="no-print fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-700 active:scale-95 transition"
          aria-label="Open Hinglish AI Chat"
        >
          <Bot className="h-5 w-5" />
          <span className="hidden sm:inline">Ask AI (Hinglish)</span>
        </button>
      )}

      {chatDrawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[2px]">
          <div className="w-full sm:w-[420px] h-full shadow-2xl">
            <ChatInterface compact onClose={() => setChatDrawerOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
