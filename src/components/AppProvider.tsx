"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { AuthSessionUser } from "@/lib/auth";
import { getOfflineDb } from "@/lib/offline/db";
import { drainSyncQueue, enqueueSyncMutation } from "@/lib/offline/sync-manager";
import {
  defaultCompletedMilestones,
  demoUser,
  seedHackathons,
  seedJobs,
  seedPullRequests,
  seedRoadmaps,
} from "@/lib/seed-data";
import type {
  AppAlert,
  ApplicationRecord,
  ApplicationStage,
  JobListing,
  MockInterviewRecord,
  PullRequestLog,
  RoadmapMilestone,
  UserProfile,
} from "@/lib/types";
import { computeReadinessScore, daysUntil, formatDeadlineLabel } from "@/lib/utils";

interface AppContextValue {
  user: UserProfile;
  authUser: AuthSessionUser | null;
  configuredProviders: { google: boolean; github: boolean };
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  signOut: () => Promise<void>;
  jobs: JobListing[];
  completedMilestones: string[];
  bookmarkedJobIds: string[];
  applications: Record<string, ApplicationRecord>;
  pinnedHackathonIds: string[];
  pullRequests: PullRequestLog[];
  alerts: AppAlert[];
  unreadAlertCount: number;
  markAlertRead: (alertId: string) => void;
  markAllAlertsRead: () => void;
  dismissAlert: (alertId: string) => void;
  isOnline: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  chatDrawerOpen: boolean;
  setChatDrawerOpen: (open: boolean) => void;
  toggleMilestone: (milestoneId: string) => Promise<void>;
  toggleBookmark: (jobId: string) => Promise<void>;
  updateApplicationStage: (
    jobId: string,
    stage: ApplicationStage,
    notes?: string,
    referralName?: string
  ) => Promise<void>;
  toggleHackathonPin: (hackathonId: string) => Promise<void>;
  triggerManualSync: () => Promise<void>;
  addPullRequest: (pr: PullRequestLog) => void;
  getJobReadiness: (job: JobListing) => { score: number; matched: string[]; missing: string[] };
  overallReadiness: number;
  allMilestones: RoadmapMilestone[];
}

const AppContext = createContext<AppContextValue | null>(null);

const INITIAL_APPLICATIONS: Record<string, ApplicationRecord> = {
  job_razorpay_sde: {
    id: "app_rzp",
    jobId: "job_razorpay_sde",
    stage: "REFERRAL_REQUESTED",
    notes: "Sent portfolio link + Oppia PR #20412 to backend engineer.",
    referralName: "Karan Mehta",
    coldDmSentAt: "2026-12-25T09:00:00.000Z",
    updatedAt: "2026-12-25T09:00:00.000Z",
  },
  job_supabase_dx: {
    id: "app_supa",
    jobId: "job_supabase_dx",
    stage: "SAVED",
    notes: "Highlight IndexedDB offline sync work before applying.",
    referralName: "",
    coldDmSentAt: null,
    updatedAt: "2026-12-27T08:00:00.000Z",
  },
};

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

function getOnlineServerSnapshot() {
  return true;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile>(demoUser);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [configuredProviders, setConfiguredProviders] = useState({ google: false, github: false });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [jobs, setJobs] = useState<JobListing[]>(seedJobs);
  const [completedMilestones, setCompletedMilestones] = useState<string[]>(defaultCompletedMilestones);
  const [bookmarkedJobIds, setBookmarkedJobIds] = useState<string[]>([
    "job_razorpay_sde",
    "job_supabase_dx",
  ]);
  const [applications, setApplications] =
    useState<Record<string, ApplicationRecord>>(INITIAL_APPLICATIONS);
  const [pinnedHackathonIds, setPinnedHackathonIds] = useState<string[]>([
    "hack_gsoc_2027",
    "hack_ai_agents",
  ]);
  const [pullRequests, setPullRequests] = useState<PullRequestLog[]>(seedPullRequests);
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>([]);

  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getOnlineServerSnapshot
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);

  const allMilestones = seedRoadmaps.flatMap((t) => t.milestones);
  const skillsByMilestone = Object.fromEntries(allMilestones.map((m) => [m.id, m.skills]));

  const refreshQueueCount = useCallback(async () => {
    const db = getOfflineDb();
    if (!db) return;
    const count = await db.sync_queue.count();
    setPendingSyncCount(count);
  }, []);

  const persistUserCloudState = useCallback(
    async (partial: {
      completedMilestones?: string[];
      bookmarkedJobIds?: string[];
      applications?: Record<string, ApplicationRecord>;
      pinnedHackathonIds?: string[];
      transcripts?: MockInterviewRecord[];
    }) => {
      if (!authUser) return;
      try {
        await fetch("/api/user/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(partial),
        });
      } catch {
        /* offline: will sync on reconnect */
      }
    },
    [authUser]
  );

  const triggerManualSync = useCallback(async () => {
    const result = await drainSyncQueue();
    setPendingSyncCount(result.remaining);
    if (result.synced > 0 || result.remaining === 0) {
      setLastSyncedAt(new Date().toISOString());
    }
  }, []);

  // Hydrate offline IndexedDB + register Service Worker + check Google/GitHub session
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "TRIGGER_SYNC_QUEUE") {
          void triggerManualSync();
        }
      });
    }

    const hydrate = async () => {
      if (typeof window !== "undefined") {
        try {
          const r = localStorage.getItem("proofgrid_alerts_read");
          const d = localStorage.getItem("proofgrid_alerts_dismissed");
          if (r) setReadAlertIds(JSON.parse(r) as string[]);
          if (d) setDismissedAlertIds(JSON.parse(d) as string[]);
        } catch {
          /* ignore corrupt storage */
        }
      }

      const db = getOfflineDb();
      if (db) {
        // Always upsert latest seedJobs so newly added programs (STEP, Explore, GSoC) appear immediately
        await db.jobs.bulkPut(seedJobs);
        setJobs(await db.jobs.toArray());

        const savedBm = await db.bookmarks.toArray();
        if (savedBm.length > 0) setBookmarkedJobIds(savedBm.map((b) => b.jobId));

        const savedApps = await db.applications.toArray();
        if (savedApps.length > 0) {
          const map: Record<string, ApplicationRecord> = {};
          savedApps.forEach((a) => (map[a.jobId] = a));
          setApplications(map);
        }

        const savedProgress = await db.roadmapProgress.toArray();
        if (savedProgress.length > 0) {
          setCompletedMilestones(
            savedProgress.filter((p) => p.completed).map((p) => p.milestoneId)
          );
        }

        const savedPins = await db.hackathonPins.toArray();
        if (savedPins.length > 0) setPinnedHackathonIds(savedPins.map((p) => p.hackathonId));

        await refreshQueueCount();
      }

      // Check auth session & restore per-user cloud progress if signed in
      try {
        const sRes = await fetch("/api/auth/session");
        if (sRes.ok) {
          const sData = (await sRes.json()) as {
            user: AuthSessionUser | null;
            configuredProviders: { google: boolean; github: boolean };
          };
          setConfiguredProviders(sData.configuredProviders);
          if (sData.user) {
            setAuthUser(sData.user);
            setUser((prev) => ({
              ...prev,
              id: sData.user!.id,
              email: sData.user!.email,
              name: sData.user!.name,
              username: sData.user!.username,
              provider: sData.user!.provider,
              avatarUrl: sData.user!.avatarUrl,
            }));

            const stRes = await fetch("/api/user/state");
            if (stRes.ok) {
              const stData = (await stRes.json()) as {
                state: {
                  completedMilestones?: string[];
                  bookmarkedJobIds?: string[];
                  applications?: Record<string, ApplicationRecord>;
                  pinnedHackathonIds?: string[];
                } | null;
              };
              if (stData.state) {
                if (stData.state.completedMilestones?.length) {
                  setCompletedMilestones(stData.state.completedMilestones);
                }
                if (stData.state.bookmarkedJobIds?.length) {
                  setBookmarkedJobIds(stData.state.bookmarkedJobIds);
                }
                if (stData.state.applications) {
                  setApplications(stData.state.applications);
                }
                if (stData.state.pinnedHackathonIds?.length) {
                  setPinnedHackathonIds(stData.state.pinnedHackathonIds);
                }
              }
            }
          }
        }
      } catch {
        /* offline */
      }
    };

    void hydrate();

    if (typeof navigator !== "undefined" && navigator.onLine) {
      fetch("/api/jobs")
        .then((r) => r.json())
        .then(async (data: { jobs?: JobListing[] }) => {
          if (data.jobs?.length) {
            setJobs(data.jobs);
            const db = getOfflineDb();
            if (db) await db.jobs.bulkPut(data.jobs);
          }
        })
        .catch(() => {});
    }

    const handleOnline = () => {
      void triggerManualSync();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [refreshQueueCount, triggerManualSync]);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      /* ignore */
    }
    setAuthUser(null);
    setUser(demoUser);
  }, []);

  const toggleMilestone = useCallback(
    async (milestoneId: string) => {
      let nextList: string[] = [];
      let nextCompleted = false;
      setCompletedMilestones((prev) => {
        const has = prev.includes(milestoneId);
        nextCompleted = !has;
        nextList = has ? prev.filter((id) => id !== milestoneId) : [...prev, milestoneId];
        return nextList;
      });

      const db = getOfflineDb();
      if (db) {
        await db.roadmapProgress.put({
          milestoneId,
          completed: nextCompleted,
          updatedAt: new Date().toISOString(),
        });
      }
      await enqueueSyncMutation("MILESTONE_TOGGLE", { milestoneId, completed: nextCompleted });
      await persistUserCloudState({ completedMilestones: nextList });
      await refreshQueueCount();
    },
    [persistUserCloudState, refreshQueueCount]
  );

  const toggleBookmark = useCallback(
    async (jobId: string) => {
      let nextList: string[] = [];
      let isNowSaved = false;
      setBookmarkedJobIds((prev) => {
        const has = prev.includes(jobId);
        isNowSaved = !has;
        nextList = has ? prev.filter((id) => id !== jobId) : [...prev, jobId];
        return nextList;
      });

      const db = getOfflineDb();
      if (db) {
        if (isNowSaved) await db.bookmarks.put({ jobId, savedAt: new Date().toISOString() });
        else await db.bookmarks.delete(jobId);
      }
      await enqueueSyncMutation("BOOKMARK_TOGGLE", { jobId, saved: isNowSaved });
      await persistUserCloudState({ bookmarkedJobIds: nextList });
      await refreshQueueCount();
    },
    [persistUserCloudState, refreshQueueCount]
  );

  const updateApplicationStage = useCallback(
    async (jobId: string, stage: ApplicationStage, notes?: string, referralName?: string) => {
      const record: ApplicationRecord = {
        id: applications[jobId]?.id ?? `app_${jobId}`,
        jobId,
        stage,
        notes: notes ?? applications[jobId]?.notes ?? "",
        referralName: referralName ?? applications[jobId]?.referralName ?? "",
        coldDmSentAt:
          stage === "REFERRAL_REQUESTED"
            ? new Date().toISOString()
            : applications[jobId]?.coldDmSentAt ?? null,
        updatedAt: new Date().toISOString(),
      };
      const nextMap = { ...applications, [jobId]: record };
      setApplications(nextMap);
      const db = getOfflineDb();
      if (db) await db.applications.put(record);
      await enqueueSyncMutation("APPLICATION_UPDATE", { ...record });
      await persistUserCloudState({ applications: nextMap });
      await refreshQueueCount();
    },
    [applications, persistUserCloudState, refreshQueueCount]
  );

  const toggleHackathonPin = useCallback(
    async (hackathonId: string) => {
      let nextList: string[] = [];
      let pinned = false;
      setPinnedHackathonIds((prev) => {
        const has = prev.includes(hackathonId);
        pinned = !has;
        nextList = has ? prev.filter((id) => id !== hackathonId) : [...prev, hackathonId];
        return nextList;
      });
      const db = getOfflineDb();
      if (db) {
        if (pinned)
          await db.hackathonPins.put({ hackathonId, pinnedAt: new Date().toISOString() });
        else await db.hackathonPins.delete(hackathonId);
      }
      await enqueueSyncMutation("HACKATHON_PIN", { hackathonId, pinned });
      await persistUserCloudState({ pinnedHackathonIds: nextList });
      await refreshQueueCount();
    },
    [persistUserCloudState, refreshQueueCount]
  );

  const addPullRequest = useCallback((pr: PullRequestLog) => {
    setPullRequests((prev) => [pr, ...prev]);
    setUser((u) => ({ ...u, reputationScore: u.reputationScore + 25 }));
  }, []);

  // Live Deadline & Update Alerts (BUG 4 fix)
  const alerts: AppAlert[] = useMemo(() => {
    const items: AppAlert[] = [];

    // 1. Job deadline alerts (closing within 12 days)
    for (const job of jobs) {
      const d = daysUntil(job.deadline);
      if (d !== null && d >= 0 && d <= 12) {
        const id = `deadline_job_${job.id}`;
        if (!dismissedAlertIds.includes(id)) {
          items.push({
            id,
            category: "DEADLINE",
            severity: d <= 5 ? "urgent" : "info",
            title: `${job.company} — ${formatDeadlineLabel(job.deadline)}`,
            message: `${job.role} (${job.eligibleYears.map((y) => `Yr ${y}`).join(", ")}). Confirm on official portal before applying.`,
            href: "/jobs",
            createdAt: job.lastVerifiedAt ?? "2026-12-27T08:00:00.000Z",
            read: readAlertIds.includes(id),
          });
        }
      }
    }

    // 2. Pinned hackathon alerts
    for (const h of seedHackathons) {
      if (!pinnedHackathonIds.includes(h.id)) continue;
      const d = daysUntil(h.deadline);
      if (d !== null && d >= 0 && d <= 20) {
        const id = `deadline_hack_${h.id}`;
        if (!dismissedAlertIds.includes(id)) {
          items.push({
            id,
            category: "HACKATHON",
            severity: d <= 7 ? "urgent" : "info",
            title: `Hackathon: ${h.name}`,
            message: `${formatDeadlineLabel(h.deadline)} • ${h.prizePool}`,
            href: "/opensource",
            createdAt: "2026-12-27T08:00:00.000Z",
            read: readAlertIds.includes(id),
          });
        }
      }
    }

    // 3. Pending offline sync update alert
    if (pendingSyncCount > 0) {
      const id = `sync_pending_${pendingSyncCount}`;
      if (!dismissedAlertIds.includes(id)) {
        items.push({
          id,
          category: "SYNC",
          severity: "info",
          title: `${pendingSyncCount} offline change(s) waiting to sync`,
          message: "Tap the sync pill in the header or reconnect to upload queued updates.",
          createdAt: "2026-12-27T08:00:00.000Z",
          read: readAlertIds.includes(id),
        });
      }
    }

    // 4. Platform update alert (always visible until dismissed)
    const updateId = "update_flagship_programs_2026";
    if (!dismissedAlertIds.includes(updateId)) {
      items.push({
        id: updateId,
        category: "UPDATE",
        severity: "success",
        title: "New FAANG & GSoC listings added",
        message: "Google STEP, Microsoft Explore, Amazon, Meta & GSoC are now filterable under /jobs.",
        href: "/jobs",
        createdAt: "2026-12-27T09:00:00.000Z",
        read: readAlertIds.includes(updateId),
      });
    }

    return items.sort((a, b) => (a.severity === "urgent" ? -1 : b.severity === "urgent" ? 1 : 0));
  }, [dismissedAlertIds, jobs, pendingSyncCount, pinnedHackathonIds, readAlertIds]);

  const unreadAlertCount = alerts.filter((a) => !a.read).length;

  const markAlertRead = useCallback((alertId: string) => {
    setReadAlertIds((prev) => {
      if (prev.includes(alertId)) return prev;
      const next = [...prev, alertId];
      if (typeof window !== "undefined") {
        localStorage.setItem("proofgrid_alerts_read", JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const markAllAlertsRead = useCallback(() => {
    const next = Array.from(new Set([...readAlertIds, ...alerts.map((a) => a.id)]));
    setReadAlertIds(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("proofgrid_alerts_read", JSON.stringify(next));
    }
  }, [alerts, readAlertIds]);

  const dismissAlert = useCallback((alertId: string) => {
    setDismissedAlertIds((prev) => {
      if (prev.includes(alertId)) return prev;
      const next = [...prev, alertId];
      if (typeof window !== "undefined") {
        localStorage.setItem("proofgrid_alerts_dismissed", JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const getJobReadiness = useCallback(
    (job: JobListing) =>
      computeReadinessScore(
        completedMilestones,
        job.requiredSkills,
        skillsByMilestone,
        pullRequests.length
      ),
    [completedMilestones, pullRequests.length, skillsByMilestone]
  );

  const overallReadiness = jobs.length
    ? Math.round(jobs.reduce((acc, j) => acc + getJobReadiness(j).score, 0) / jobs.length)
    : 0;

  return (
    <AppContext.Provider
      value={{
        user,
        authUser,
        configuredProviders,
        authModalOpen,
        setAuthModalOpen,
        signOut,
        jobs,
        completedMilestones,
        bookmarkedJobIds,
        applications,
        pinnedHackathonIds,
        pullRequests,
        alerts,
        unreadAlertCount,
        markAlertRead,
        markAllAlertsRead,
        dismissAlert,
        isOnline,
        pendingSyncCount,
        lastSyncedAt,
        chatDrawerOpen,
        setChatDrawerOpen,
        toggleMilestone,
        toggleBookmark,
        updateApplicationStage,
        toggleHackathonPin,
        triggerManualSync,
        addPullRequest,
        getJobReadiness,
        overallReadiness,
        allMilestones,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
