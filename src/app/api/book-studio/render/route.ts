import { spawn } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";

const RenderRequestSchema = z.object({
  bookProjectId: z.string().min(2),
  episodeNumber: z.number().int().min(1),
  projectTitle: z.string().min(1),
  episodeTitle: z.string().min(1),
  totalPages: z.number().int().min(1),
  languageMode: z.enum(["ENGLISH", "HINGLISH"]),
  slides: z
    .array(
      z.object({
        index: z.number().int().min(0),
        title: z.string(),
        bullets: z.array(z.string()),
        narrationEn: z.string(),
        narrationHi: z.string(),
        citationTag: z.string(),
        durationSec: z.number().int().min(1),
        diagramType: z.enum(["flow", "layers", "comparison", "timeline"]),
      })
    )
    .min(1),
});

function getRenderDir(bookProjectId: string, episodeNumber: number) {
  return path.join(
    process.cwd(),
    "public",
    "renders",
    bookProjectId,
    `ep-${episodeNumber}`
  );
}

function normalizeWorkerUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const checkHealth = searchParams.get("checkHealth");
  const workerUrl = normalizeWorkerUrl(process.env.VIDEO_WORKER_URL);

  if (checkHealth === "1") {
    if (!workerUrl) {
      console.error("[book-studio/render] /health check skipped: VIDEO_WORKER_URL is not set");
      return NextResponse.json(
        { ok: false, error: "VIDEO_WORKER_URL is not set", workerUrl: null },
        { status: 503 }
      );
    }
    const healthUrl = `${workerUrl}/health`;
    console.log(`[book-studio/render] Checking worker health: ${healthUrl}`);
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(8000) });
      const text = await res.text();
      console.log(`[book-studio/render] Worker /health status=${res.status} body=${text}`);
      return NextResponse.json({
        ok: res.ok,
        status: res.status,
        workerUrl: healthUrl,
        body: text,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown fetch error";
      console.error(`[book-studio/render] Worker /health failed (${healthUrl}): ${msg}`);
      return NextResponse.json(
        { ok: false, workerUrl: healthUrl, error: msg },
        { status: 502 }
      );
    }
  }

  const bookProjectId = searchParams.get("bookProjectId");
  const episodeNumber = Number(searchParams.get("episodeNumber") || "1");

  if (!bookProjectId) {
    return NextResponse.json({ error: "bookProjectId is required" }, { status: 400 });
  }

  // On Vercel / when VIDEO_WORKER_URL is configured, fetch status & MP4 links from the Render worker
  if (workerUrl) {
    const statusUrl = `${workerUrl}/status?bookProjectId=${encodeURIComponent(bookProjectId)}&episodeNumber=${episodeNumber}`;
    try {
      const res = await fetch(statusUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { status: "FAILED", error: `Worker status check returned HTTP ${res.status}` },
          { status: 502 }
        );
      }
      const data = (await res.json()) as {
        status?: string;
        mp4Url?: string;
        mp3Url?: string;
        [key: string]: unknown;
      };
      if (data.mp4Url && data.mp4Url.startsWith("/")) {
        data.mp4Url = `${workerUrl}${data.mp4Url}`;
      }
      if (data.mp3Url && data.mp3Url.startsWith("/")) {
        data.mp3Url = `${workerUrl}${data.mp3Url}`;
      }
      return NextResponse.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach worker status";
      console.error(`[book-studio/render] GET ${statusUrl} failed: ${msg}`);
      return NextResponse.json({ status: "FAILED", error: msg }, { status: 502 });
    }
  }

  const epDir = getRenderDir(bookProjectId, episodeNumber);
  const statusPath = path.join(epDir, "status.json");
  const mp4Path = path.join(epDir, "episode.mp4");

  try {
    const raw = await readFile(statusPath, "utf-8");
    return NextResponse.json(JSON.parse(raw));
  } catch {
    // Check if an already-rendered episode.mp4 exists on disk
    try {
      const info = await stat(mp4Path);
      return NextResponse.json({
        status: "COMPLETED",
        mp4Path,
        mp4Url: `/renders/${bookProjectId}/ep-${episodeNumber}/episode.mp4`,
        mp3Url: `/renders/${bookProjectId}/ep-${episodeNumber}/summary.mp3`,
        fileSizeBytes: info.size,
      });
    } catch {
      return NextResponse.json({ status: "NOT_STARTED" });
    }
  }
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = RenderRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid render job payload" }, { status: 400 });
    }

    const jobPayload = {
      ...parsed.data,
      outDir: path.join(process.cwd(), "public", "renders"),
    };

    // 1. Dedicated external worker server (for Vercel production)
    const workerUrl = normalizeWorkerUrl(process.env.VIDEO_WORKER_URL);
    console.log(
      `[book-studio/render] POST received. VERCEL=${process.env.VERCEL ?? "0"} VIDEO_WORKER_URL=${workerUrl ?? "(unset)"}`
    );

    if (workerUrl) {
      const targetUrl = `${workerUrl}/render`;
      console.log(`[book-studio/render] Calling external worker: ${targetUrl}`);
      try {
        const res = await fetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(jobPayload),
          signal: AbortSignal.timeout(15000),
        });
        const respText = await res.text().catch(() => "");
        console.log(
          `[book-studio/render] External worker response status=${res.status} body=${respText.slice(0, 200)}`
        );
        if (!res.ok) {
          return NextResponse.json(
            {
              error: `External video worker (${targetUrl}) returned HTTP ${res.status}${respText ? `: ${respText.slice(0, 140)}` : ""}`,
              workerUrl: targetUrl,
              workerStatus: res.status,
            },
            { status: 502 }
          );
        }
        return NextResponse.json(
          { queued: true, mode: "external-worker", status: "QUEUED", workerUrl: targetUrl },
          { status: 202 }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown network error";
        console.error(`[book-studio/render] Error calling ${targetUrl}: ${msg}`);
        return NextResponse.json(
          {
            error: `Failed to reach external video worker at ${targetUrl}: ${msg}`,
            workerUrl: targetUrl,
          },
          { status: 502 }
        );
      }
    }

    // 2. Vercel serverless cannot run FFmpeg or keep background workers alive
    if (process.env.VERCEL === "1") {
      return NextResponse.json(
        {
          error:
            "Real MP4 rendering requires a dedicated Node.js + FFmpeg background worker server. Set VIDEO_WORKER_URL in Vercel Environment Variables pointing to `node workers/video-worker.mjs --serve`.",
          workerRequired: true,
        },
        { status: 503 }
      );
    }

    // 3. Local background worker process (detached, non-blocking)
    const epDir = getRenderDir(parsed.data.bookProjectId, parsed.data.episodeNumber);
    await mkdir(epDir, { recursive: true });
    const jobPath = path.join(epDir, "job.json");
    const statusPath = path.join(epDir, "status.json");

    await writeFile(jobPath, JSON.stringify(jobPayload, null, 2), "utf-8");
    await writeFile(
      statusPath,
      JSON.stringify(
        {
          bookProjectId: parsed.data.bookProjectId,
          episodeNumber: parsed.data.episodeNumber,
          totalPages: parsed.data.totalPages,
          status: "QUEUED",
          stage: "Queued for background FFmpeg worker",
          updatedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      "utf-8"
    );

    const workerScript = path.join(process.cwd(), "workers", "video-worker.mjs");
    const child = spawn(process.execPath, [workerScript, jobPath], {
      detached: true,
      stdio: "ignore",
      cwd: process.cwd(),
    });
    child.unref();

    return NextResponse.json(
      {
        queued: true,
        mode: "detached-local-worker",
        status: "QUEUED",
        expectedMp4Url: `/renders/${parsed.data.bookProjectId}/ep-${parsed.data.episodeNumber}/episode.mp4`,
      },
      { status: 202 }
    );
  } catch {
    return NextResponse.json({ error: "Failed to queue video render" }, { status: 500 });
  }
}
