/**
 * ProofGrid — Async Job Queue Definitions (BullMQ + Redis)
 * Modular worker orchestration for book ingestion, FFmpeg/Remotion rendering, and GitHub sync.
 */

export interface BookIngestionJob {
  bookProjectId: string;
  sourceType: "PDF_UPLOAD" | "TITLE_RESEARCH";
  filePath?: string;
  title: string;
  author?: string;
  totalPages: number;
  languageMode: "ENGLISH" | "HINGLISH";
}

export interface VideoRenderJob {
  bookProjectId: string;
  episodeId: string;
  episodeNumber: number;
  languageMode: "ENGLISH" | "HINGLISH";
  outputDir: string;
  formats: Array<"hls" | "mp4" | "mp3" | "vtt">;
}

export interface GitHubSyncJob {
  userId: string;
  repoFullName: string;
  prNumber: number;
  deliveryId: string;
}

export const QUEUE_NAMES = {
  BOOK_INGESTION: "proofgrid:book-ingestion",
  VIDEO_RENDER: "proofgrid:video-render",
  GITHUB_SYNC: "proofgrid:github-sync",
} as const;

export const REDIS_CONNECTION = {
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
};

/**
 * Dynamically creates BullMQ queues when Redis is available in worker/production runtime.
 * Prevents crashing Next.js builds when Redis is not provisioned locally.
 */
export async function enqueueJob<T>(queueName: string, name: string, data: T) {
  if (!process.env.REDIS_URL) {
    return {
      queued: false,
      mode: "inline-fallback" as const,
      queueName,
      jobId: `local-${Date.now()}`,
    };
  }
  try {
    // Dynamic import so Next.js serverless bundle never fails if bullmq is run externally
    const modName = "bullmq";
    const bullmq = (await import(/* webpackIgnore: true */ modName)) as {
      Queue: new (q: string, opts: { connection: { url: string } }) => {
        add: (n: string, d: T, o?: Record<string, unknown>) => Promise<{ id?: string }>;
        close: () => Promise<void>;
      };
    };
    const queue = new bullmq.Queue(queueName, { connection: REDIS_CONNECTION });
    const job = await queue.add(name, data, {
      attempts: 3,
      backoff: { type: "exponential", delay: 3000 },
      removeOnComplete: 50,
    });
    await queue.close();
    return { queued: true, mode: "bullmq" as const, queueName, jobId: job.id ?? name };
  } catch (err) {
    return {
      queued: false,
      mode: "inline-fallback" as const,
      queueName,
      jobId: `fallback-${Date.now()}`,
      reason: err instanceof Error ? err.message : "Redis unavailable",
    };
  }
}
