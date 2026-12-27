"use client";

import React, { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { getOfflineDb } from "@/lib/offline/db";
import { drainSyncQueue, enqueueSyncMutation } from "@/lib/offline/sync-manager";
import {
  defaultCompletedMilestones,
  demoUser,
  seedJobs,
  seedPullRequests,
  seedRoadmaps,
} from "@/lib/seed-data";
import type {
  ApplicationRecord,
  ApplicationStage,
  JobListing,
  PullRequestLog,
  RoadmapMilestone,
  UserProfile,
} from "@/lib/types";
import { computeReadinessScore } from "@/lib/utils";

interface AppContextValue {
  user: UserProfile;
  jobs: JobListing[];
  completedMilestones: string[];
  bookmarkedJobIds: string[];
  applications: Record<string, ApplicationRecord>;
  pinnedHackathonIds: string[];
  pullRequests: PullRequestLog[];
  isOnline: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  chatDrawerOpen: boolean;
  setChatDrawerOpen: (open: boolean) => void;
  toggleMilestone: (milestoneId: string) => Promise<void>;
  toggleBookmark: (jobId: string) => Promise<void>;
  updateApplicationStage: (jobId: string, stage: ApplicationStage, notes?: string, referralName?: string) => Promise<void>;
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
  const [jobs, setJobs] = useState<JobListing[]>(seedJobs);
  const [completedMilestones, setCompletedMilestones] = useState<string[]>(defaultCompletedMilestones);
  const [bookmarkedJobIds, setBookmarkedJobIds] = useState<string[]>(["job_razorpay_sde", "job_supabase_dx"]);
  const [applications, setApplications] = useState<Record<string, ApplicationRecord>>(INITIAL_APPLICATIONS);
  const [pinnedHackathonIds, setPinnedHackathonIds] = useState<string[]>(["hack_gsoc_2027", "hack_ai_agents"]);
  const [pullRequests, setPullRequests] = useState<PullRequestLog[]>(seedPullRequests);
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

  const triggerManualSync = useCallback(async () => {
    const result = await drainSyncQueue();
    setPendingSyncCount(result.remaining);
    if (result.synced > 0 || result.remaining === 0) {
      setLastSyncedAt(new Date().toISOString());
    }
  }, []);

  // Hydrate offline IndexedDB + register Service Worker + wire reconnect sync
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* ignore registration errors in private/restricted tabs */
      });
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "TRIGGER_SYNC_QUEUE") {
          void triggerManualSync();
        }
      });
    }

    const hydrate = async () => {
      const db = getOfflineDb();
      if (!db) return;

      // Seed jobs into IndexedDB so /jobs works 100% offline
      const existingJobs = await db.jobs.count();
      if (existingJobs === 0) {
        await db.jobs.bulkPut(seedJobs);
      } else {
        setJobs(await db.jobs.toArray());
      }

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
        setCompletedMilestones(savedProgress.filter((p) => p.completed).map((p) => p.milestoneId));
      }

      const savedPins = await db.hackathonPins.toArray();
      if (savedPins.length > 0) setPinnedHackathonIds(savedPins.map((p) => p.hackathonId));

      await refreshQueueCount();
    };

    void hydrate();

    // Refresh latest jobs from API when online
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
        .catch(() => {
          /* remain on cached IndexedDB jobs */
        });
    }

    const handleOnline = () => {
      void triggerManualSync();
    };

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [refreshQueueCount, triggerManualSync]);

  const toggleMilestone = useCallback(
    async (milestoneId: string) => {
      let nextCompleted = false;
      setCompletedMilestones((prev) => {
        const has = prev.includes(milestoneId);
        nextCompleted = !has;
        return has ? prev.filter((id) => id !== milestoneId) : [...prev, milestoneId];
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
      await refreshQueueCount();
    },
    [refreshQueueCount]
  );

  const toggleBookmark = useCallback(
    async (jobId: string) => {
      let isNowSaved = false;
      setBookmarkedJobIds((prev) => {
        const has = prev.includes(jobId);
        isNowSaved = !has;
        return has ? prev.filter((id) => id !== jobId) : [...prev, jobId];
      });

      const db = getOfflineDb();
      if (db) {
        if (isNowSaved) await db.bookmarks.put({ jobId, savedAt: new Date().toISOString() });
        else await db.bookmarks.delete(jobId);
      }
      await enqueueSyncMutation("BOOKMARK_TOGGLE", { jobId, saved: isNowSaved });
      await refreshQueueCount();
    },
    [refreshQueueCount]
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
      setApplications((prev) => ({ ...prev, [jobId]: record }));
      const db = getOfflineDb();
      if (db) await db.applications.put(record);
      await enqueueSyncMutation("APPLICATION_UPDATE", { ...record });
      await refreshQueueCount();
    },
    [applications, refreshQueueCount]
  );

  const toggleHackathonPin = useCallback(
    async (hackathonId: string) => {
      let pinned = false;
      setPinnedHackathonIds((prev) => {
        const has = prev.includes(hackathonId);
        pinned = !has;
        return has ? prev.filter((id) => id !== hackathonId) : [...prev, hackathonId];
      });
      const db = getOfflineDb();
      if (db) {
        if (pinned) await db.hackathonPins.put({ hackathonId, pinnedAt: new Date().toISOString() });
        else await db.hackathonPins.delete(hackathonId);
      }
      await enqueueSyncMutation("HACKATHON_PIN", { hackathonId, pinned });
      await refreshQueueCount();
    },
    [refreshQueueCount]
  );

  const addPullRequest = useCallback((pr: PullRequestLog) => {
    setPullRequests((prev) => [pr, ...prev]);
    setUser((u) => ({ ...u, reputationScore: u.reputationScore + 25 }));
  }, []);

  const getJobReadiness = useCallback(
    (job: JobListing) =>
      computeReadinessScore(completedMilestones, job.requiredSkills, skillsByMilestone, pullRequests.length),
    [completedMilestones, pullRequests.length, skillsByMilestone]
  );

  const overallReadiness = jobs.length
    ? Math.round(jobs.reduce((acc, j) => acc + getJobReadiness(j).score, 0) / jobs.length)
    : 0;

  return (
    <AppContext.Provider
      value={{
        user,
        jobs,
        completedMilestones,
        bookmarkedJobIds,
        applications,
        pinnedHackathonIds,
        pullRequests,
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
