"use client";

import React from "react";
import { AlertCircle, CheckCircle2, LogOut, X } from "lucide-react";
import { useApp } from "./AppProvider";

export function AuthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { authUser, configuredProviders, signOut } = useApp();

  if (!open) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "https://student-help-mu.vercel.app";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold">
              {authUser ? "Your Account" : "Sign in to ProofGrid"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Save your roadmap progress, bookmarks, applications, and interview transcripts under your own account.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close sign in dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {authUser ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 flex items-center gap-3">
              {authUser.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={authUser.avatarUrl}
                  alt={authUser.name}
                  className="h-11 w-11 rounded-full border border-emerald-300"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-600 text-white font-bold">
                  {authUser.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{authUser.name}</p>
                <p className="text-xs text-slate-500 truncate">{authUser.email}</p>
                <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 mt-0.5">
                  <CheckCircle2 className="h-3 w-3" /> Connected via {authUser.provider}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                await signOut();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 transition"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <a
              href="/api/auth/google"
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2.5 px-4 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
              {!configuredProviders.google && (
                <span className="text-[10px] font-normal text-amber-600">(env setup needed)</span>
              )}
            </a>

            <a
              href="/api/auth/github"
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-2.5 px-4 text-sm font-semibold hover:opacity-90 transition"
            >
              <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 .5C5.37.5 0 5.87 0 12.5c0 5.31 3.435 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.295 24 17.805 24 12.5 24 5.87 18.63.5 12 .5z" />
              </svg>
              Continue with GitHub
              {!configuredProviders.github && (
                <span className="text-[10px] font-normal text-amber-400 dark:text-amber-700">(env setup needed)</span>
              )}
            </a>

            {(!configuredProviders.google || !configuredProviders.github) && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-semibold flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" /> OAuth setup for this deployment
                </p>
                <p>
                  Add <code className="font-mono">GOOGLE_CLIENT_ID</code> / <code className="font-mono">GOOGLE_CLIENT_SECRET</code> and/or{" "}
                  <code className="font-mono">GITHUB_CLIENT_ID</code> / <code className="font-mono">GITHUB_CLIENT_SECRET</code> plus <code className="font-mono">AUTH_SECRET</code>.
                </p>
                <p className="font-mono text-[10px] break-all">
                  Google callback: {origin}/api/auth/google/callback<br />
                  GitHub callback: {origin}/api/auth/github/callback
                </p>
              </div>
            )}

            <p className="text-[11px] text-center text-slate-500">
              While signed out, your progress and bookmarks stay saved locally on this device.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
