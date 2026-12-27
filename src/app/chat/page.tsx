"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { ChatInterface } from "@/components/ChatDrawer";

export default function ChatPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hinglish & English AI Copilot</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Code-switches naturally between English and Romanized Hinglish for roadmap Q&A, navigation, and off-campus troubleshooting.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Zero Fabricated Deadlines
        </span>
      </div>
      <ChatInterface />
    </div>
  );
}
