"use client";

import Dexie, { type Table } from "dexie";
import type {
  ApplicationRecord,
  BookProjectRecord,
  ChatMessage,
  JobListing,
  MockInterviewRecord,
  SyncQueueItem,
} from "../types";

export interface DownloadedMediaItem {
  id: string;
  userId?: string;
  bookProjectId: string;
  episodeId: string;
  episodeNumber?: number;
  durationMin?: number;
  pageRange?: string | null;
  totalPages?: number;
  sourceType?: "PDF_UPLOAD" | "TITLE_RESEARCH";
  groundingNotice?: string;
  title: string;
  languageMode: "ENGLISH" | "HINGLISH";
  vttContent: string;
  vttEnglish?: string;
  vttHinglish?: string;
  slidesJson: string;
  summaryText: string;
  sizeBytes: number;
  downloadedAt: string;
}

export interface RoadmapProgressRow {
  milestoneId: string;
  completed: boolean;
  proofUrl?: string;
  updatedAt: string;
}

export interface BookmarkRow {
  jobId: string;
  savedAt: string;
}

export interface HackathonPinRow {
  hackathonId: string;
  pinnedAt: string;
}

/**
 * ProofGrid Offline-First IndexedDB Database via Dexie.js
 * Stores cached jobs, bookmarks, Kanban applications, roadmap progress,
 * mock interview transcripts, downloaded book media summaries, chat history,
 * and the durable FIFO background sync_queue.
 */
class ProofGridOfflineDB extends Dexie {
  jobs!: Table<JobListing, string>;
  bookmarks!: Table<BookmarkRow, string>;
  applications!: Table<ApplicationRecord, string>;
  roadmapProgress!: Table<RoadmapProgressRow, string>;
  hackathonPins!: Table<HackathonPinRow, string>;
  interviewTranscripts!: Table<MockInterviewRecord, string>;
  downloadedMedia!: Table<DownloadedMediaItem, string>;
  chatHistory!: Table<ChatMessage, string>;
  bookProjects!: Table<BookProjectRecord, string>;
  sync_queue!: Table<SyncQueueItem, number>;

  constructor() {
    super("ProofGridOfflineDB_v1");
    this.version(1).stores({
      jobs: "id, track, deadline, remote",
      bookmarks: "jobId",
      applications: "id, jobId, stage, updatedAt",
      roadmapProgress: "milestoneId, completed",
      hackathonPins: "hackathonId",
      interviewTranscripts: "id, createdAt, difficulty",
      downloadedMedia: "id, bookProjectId, episodeId, downloadedAt",
      chatHistory: "id, createdAt",
      bookProjects: "id, createdAt, sourceType",
      sync_queue: "++id, clientEventId, status, mutationType, createdAt",
    });
  }
}

let dbInstance: ProofGridOfflineDB | null = null;

export function getOfflineDb(): ProofGridOfflineDB | null {
  if (typeof window === "undefined") return null;
  if (!dbInstance) {
    dbInstance = new ProofGridOfflineDB();
  }
  return dbInstance;
}
