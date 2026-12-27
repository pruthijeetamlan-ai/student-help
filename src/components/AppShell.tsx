"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BookOpen,
  Briefcase,
  GitBranch,
  Home,
  Map,
  MessageSquare,
  Mic,
  RefreshCw,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProvider";
import { FloatingChatDrawer } from "./ChatDrawer";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/roadmaps", label: "Roadmaps", icon: Map },
  { href: "/mock-interview", label: "Mock AI", icon: Mic },
  { href: "/book-studio", label: "Books", icon: BookOpen },
  { href: "/opensource", label: "OSS & Hacks", icon: GitBranch },
  { href: "/mentorship", label: "Mentors", icon: Users },
  { href: "/portfolio", label: "Portfolio", icon: Award },
  { href: "/chat", label: "AI Chat", icon: MessageSquare },
];

const MOBILE_TABS = [
  NAV_ITEMS[0],
  NAV_ITEMS[1],
  NAV_ITEMS[2],
  NAV_ITEMS[3],
  NAV_ITEMS[4],
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isOnline, pendingSyncCount, triggerManualSync, overallReadiness, user } = useApp();

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 z-30">
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-white font-bold shadow-sm">
            PG
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">ProofGrid</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Off-Campus Proof-of-Work</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300">Live Readiness</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{overallReadiness}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all"
                style={{ width: `${overallReadiness}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-500 truncate">
              {user.name} • Yr {user.academicYear} ({user.reputationScore} rep)
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md px-4 lg:px-8 h-14">
          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-emerald-500 text-xs font-bold text-white">
              PG
            </div>
            <span className="text-sm font-bold tracking-tight">ProofGrid</span>
          </Link>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 font-medium">
              Non-IIT Merit Graph
            </span>
            <span>Medical & healthcare listings strictly excluded</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Offline / Sync Queue Pill */}
            <button
              type="button"
              onClick={() => void triggerManualSync()}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                isOnline
                  ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
              )}
              title="Click to flush durable FIFO offline sync_queue"
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span>{isOnline ? "PWA Online" : "Offline Mode"}</span>
              {pendingSyncCount > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 text-[10px] font-bold">
                  <RefreshCw className="h-2.5 w-2.5" /> {pendingSyncCount}
                </span>
              )}
            </button>

            <Link
              href={`/portfolio/${user.username}`}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium hover:border-indigo-400 transition"
            >
              <Award className="h-3.5 w-3.5 text-indigo-500" />
              @{user.username}
            </Link>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-8 py-5 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
        <div className="grid grid-cols-5 h-16">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition",
                  active
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "stroke-[2.5]")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <FloatingChatDrawer />
    </div>
  );
}
