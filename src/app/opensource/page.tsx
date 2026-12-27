"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Pin,
  Plus,
  ShieldCheck,
  Star,
  Trophy,
  Users,
  Webhook,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { seedHackathons, seedLobbies, seedRepos } from "@/lib/seed-data";
import type { PullRequestLog, TeamLobby } from "@/lib/types";
import { cn, formatDeadlineLabel } from "@/lib/utils";

export default function OpenSourcePage() {
  const { pinnedHackathonIds, toggleHackathonPin, pullRequests, addPullRequest } = useApp();
  const [tab, setTab] = useState<"repos" | "hackathons" | "lobbies" | "webhook">("repos");
  const [gsocOnly, setGsocOnly] = useState(false);
  const [lobbies, setLobbies] = useState<TeamLobby[]>(seedLobbies);
  const [teamName, setTeamName] = useState("");
  const [pitch, setPitch] = useState("");
  const [neededRole, setNeededRole] = useState("Backend / Postgres");
  const [selectedHackId, setSelectedHackId] = useState(seedHackathons[0].id);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [simRepo, setSimRepo] = useState("zulip/zulip");
  const [simPrNum, setSimPrNum] = useState("31902");
  const [simPrTitle, setSimPrTitle] = useState("Fix mobile sidebar focus trap in compose box");

  useEffect(() => {
    fetch("/api/opensource")
      .then((r) => r.json())
      .then((d: { lobbies?: TeamLobby[] }) => {
        if (d.lobbies?.length) setLobbies(d.lobbies);
      })
      .catch(() => {});
  }, []);

  const filteredRepos = seedRepos.filter((r) => !gsocOnly || r.gsocOrg);

  const simulateWebhook = async () => {
    setWebhookStatus("Sending pull_request webhook…");
    try {
      const res = await fetch("/api/webhooks/github", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-github-event": "pull_request",
        },
        body: JSON.stringify({
          simulated: true,
          repository: { full_name: simRepo },
          pull_request: {
            number: Number(simPrNum) || 999,
            title: simPrTitle,
            html_url: `https://github.com/${simRepo}/pull/${simPrNum}`,
            merged: true,
            merged_at: new Date().toISOString(),
            additions: 52,
            deletions: 14,
          },
        }),
      });
      const data = (await res.json()) as { status: string; pr?: PullRequestLog };
      if (data.pr) {
        addPullRequest(data.pr);
        setWebhookStatus(`Verified & logged ${data.pr.repoFullName}#${data.pr.prNumber} (${data.pr.verifiedHash})!`);
      } else {
        setWebhookStatus(`Status: ${data.status}`);
      }
    } catch {
      setWebhookStatus("Webhook test failed.");
    }
  };

  const createLobby = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || !pitch.trim()) return;
    try {
      const res = await fetch("/api/opensource", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_LOBBY",
          hackathonId: selectedHackId,
          teamName,
          projectPitch: pitch,
          neededRoles: [neededRole],
          maxSize: 4,
        }),
      });
      const data = (await res.json()) as { lobby?: TeamLobby };
      if (data.lobby) {
        setLobbies((prev) => [data.lobby!, ...prev]);
        setTeamName("");
        setPitch("");
      }
    } catch {
      /* ignore */
    }
  };

  const joinLobby = async (lobbyId: string) => {
    try {
      const res = await fetch("/api/opensource", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "JOIN_LOBBY", lobbyId, role: "Contributor" }),
      });
      const data = (await res.json()) as { lobby?: TeamLobby };
      if (data.lobby) {
        setLobbies((prev) => prev.map((l) => (l.id === lobbyId ? data.lobby! : l)));
      }
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <GitBranch className="h-6 w-6 text-sky-600" />
          Guided Open-Source & Hackathons
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Beginner-friendly GSoC org matching, GitHub webhook PR logging, hackathon discovery, and team-matching lobbies.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ["repos", "Beginner Repos"],
            ["hackathons", "Hackathons"],
            ["lobbies", "Team Lobbies"],
            ["webhook", "GitHub Webhook & PR Log"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition",
              tab === id
                ? "bg-indigo-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "repos" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Matched to your skills with active <code className="font-mono">good-first-issue</code> labels.
            </p>
            <button
              type="button"
              onClick={() => setGsocOnly((v) => !v)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                gsocOnly
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              )}
            >
              GSoC Orgs Only
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredRepos.map((repo) => (
              <div
                key={repo.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      {repo.gsocOrg && (
                        <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          GSoC Org
                        </span>
                      )}
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold">
                        {repo.language}
                      </span>
                      <span className="rounded-md bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        {repo.difficulty}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold">{repo.fullName}</h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-current" /> {(repo.stars / 1000).toFixed(1)}k
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{repo.description}</p>
                <div className="flex items-center justify-between pt-1 mt-auto">
                  <span className="text-xs font-medium text-emerald-600">
                    {repo.goodFirstIssues} good-first-issues open
                  </span>
                  <a
                    href={repo.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-xs font-semibold"
                  >
                    Open Repo <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "hackathons" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {seedHackathons.map((h) => {
            const pinned = pinnedHackathonIds.includes(h.id);
            return (
              <div
                key={h.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="rounded-md bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        {h.mode}
                      </span>
                      <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {formatDeadlineLabel(h.deadline)}
                      </span>
                    </div>
                    <h3 className="text-base font-bold">{h.name}</h3>
                    <p className="text-xs text-slate-500">{h.organizer}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleHackathonPin(h.id)}
                    className={cn(
                      "rounded-xl border p-2 transition",
                      pinned
                        ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600"
                        : "border-slate-200 dark:border-slate-700 text-slate-400"
                    )}
                    title="Pin deadline to /roadmaps"
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-sm font-bold text-emerald-600 flex items-center gap-1.5">
                  <Trophy className="h-4 w-4" /> {h.prizePool}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {h.themes.map((th) => (
                    <span key={th} className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-medium">
                      {th}
                    </span>
                  ))}
                </div>
                <div className="flex justify-between items-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHackId(h.id);
                      setTab("lobbies");
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Find Teammates →
                  </button>
                  <a
                    href={h.registerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Register <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "lobbies" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-3">
            {lobbies.map((lob) => {
              const hack = seedHackathons.find((h) => h.id === lob.hackathonId);
              return (
                <div
                  key={lob.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-indigo-600">{hack?.name}</p>
                      <h3 className="text-base font-bold">{lob.teamName}</h3>
                    </div>
                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-bold">
                      {lob.members.length}/{lob.maxSize}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{lob.projectPitch}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {lob.neededRoles.map((r) => (
                      <span key={r} className="rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        Needs: {r}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Users className="h-3.5 w-3.5" />
                      {lob.members.map((m) => m.name.split(" ")[0]).join(", ")}
                    </div>
                    <button
                      type="button"
                      onClick={() => void joinLobby(lob.id)}
                      disabled={lob.members.length >= lob.maxSize}
                      className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                    >
                      Join Team
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => void createLobby(e)}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit shadow-sm"
          >
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-indigo-600" /> Create Team Lobby
            </h3>
            <select
              value={selectedHackId}
              onChange={(e) => setSelectedHackId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {seedHackathons.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Team name"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <textarea
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              placeholder="One-line project pitch…"
              rows={3}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              value={neededRole}
              onChange={(e) => setNeededRole(e.target.value)}
              placeholder="Role needed (e.g. ML / UI)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Publish Lobby
            </button>
          </form>
        </div>
      )}

      {tab === "webhook" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Webhook className="h-4 w-4 text-emerald-600" /> GitHub Webhook Integration
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Endpoint: <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">POST /api/webhooks/github</code> — validates <code className="font-mono">x-hub-signature-256</code> HMAC and logs merged PRs directly into your public portfolio.
              </p>
            </div>
            <div className="space-y-2.5">
              <input
                value={simRepo}
                onChange={(e) => setSimRepo(e.target.value)}
                placeholder="owner/repo"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                value={simPrNum}
                onChange={(e) => setSimPrNum(e.target.value)}
                placeholder="PR Number"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                value={simPrTitle}
                onChange={(e) => setSimPrTitle(e.target.value)}
                placeholder="Merged PR title"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => void simulateWebhook()}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
              >
                Simulate Verified Merged PR Webhook (+25 rep)
              </button>
              {webhookStatus && (
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 rounded-xl px-3 py-2">
                  {webhookStatus}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <GitPullRequest className="h-4 w-4 text-indigo-600" /> Verified PR Proof-of-Work ({pullRequests.length})
            </h3>
            <div className="space-y-2.5">
              {pullRequests.map((pr) => (
                <div key={pr.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">
                      {pr.repoFullName}#{pr.prNumber}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" /> {pr.verifiedHash}
                    </span>
                  </div>
                  <p className="text-xs font-medium">{pr.title}</p>
                  <p className="text-[10px] text-slate-500 flex items-center gap-2">
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" /> +{pr.additions} / -{pr.deletions} • {pr.source}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
