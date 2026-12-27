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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const bookProjectId = searchParams.get("bookProjectId");
  const episodeNumber = Number(searchParams.get("episodeNumber") || "1");

  if (!bookProjectId) {
    return NextResponse.json({ error: "bookProjectId is required" }, { status: 400 });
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
    const workerUrl = process.env.VIDEO_WORKER_URL;
    if (workerUrl) {
      const res = await fetch(`${workerUrl.replace(/\/$/, "")}/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(jobPayload),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `External video worker returned HTTP ${res.status}` },
          { status: 502 }
        );
      }
      return NextResponse.json(
        { queued: true, mode: "external-worker", status: "QUEUED" },
        { status: 202 }
      );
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
