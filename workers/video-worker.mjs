/**
 * ProofGrid — Book Studio Background Video Worker
 * Converts 1 episode (script -> 1280x720 PNG slides -> narration audio -> MP4 via FFmpeg).
 *
 * Modes:
 *   1) One-shot CLI:  node workers/video-worker.mjs <job.json>
 *   2) Background HTTP/Queue Worker Server: node workers/video-worker.mjs --serve
 *
 * Runs outside Vercel serverless functions on a dedicated Node.js worker server
 * (Docker / Railway / Render / Fly.io / EC2) with ffmpeg + sharp installed.
 */

import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { createRequire } from "node:module";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const ffmpegPath = process.env.FFMPEG_PATH || require("ffmpeg-static");

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text, maxChars = 54, maxLines = 3) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length <= maxChars) {
      current = (current + " " + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function buildSlideSvg({ projectTitle, episodeNumber, episodeTitle, slide, totalSlides, languageMode }) {
  const titleLines = wrapLines(slide.title, 42, 2);
  const subtitleText = languageMode === "HINGLISH" ? slide.narrationHi : slide.narrationEn;
  const subLines = wrapLines(subtitleText, 82, 2);

  let bulletY = 305;
  const bulletsSvg = (slide.bullets || []).slice(0, 4).map((b) => {
    const bLines = wrapLines(b, 68, 2);
    const group = bLines
      .map((line, li) => {
        const y = bulletY + li * 30;
        const dot =
          li === 0
            ? `<circle cx="96" cy="${y - 8}" r="5" fill="#34d399"/>`
            : "";
        return `${dot}<text x="118" y="${y}" font-family="Segoe UI, Arial, sans-serif" font-size="23" fill="#e2e8f0">${escapeXml(line)}</text>`;
      })
      .join("");
    bulletY += bLines.length * 30 + 18;
    return group;
  }).join("");

  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="88" y="${195 + i * 48}" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="700" fill="#ffffff">${escapeXml(line)}</text>`
    )
    .join("");

  const subSvg = subLines
    .map(
      (line, i) =>
        `<text x="640" y="${640 + i * 26}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="19" fill="#fde68a">${escapeXml(line)}</text>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090d1f"/>
      <stop offset="55%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#bg)"/>
  <rect x="48" y="42" width="1184" height="636" rx="28" fill="#0f172a" fill-opacity="0.72" stroke="#334155" stroke-width="2"/>

  <!-- Top header bar -->
  <text x="88" y="92" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="600" fill="#94a3b8">${escapeXml(projectTitle.slice(0, 48))}  •  Episode ${episodeNumber}: ${escapeXml(episodeTitle.slice(0, 34))}</text>
  <rect x="935" y="66" width="258" height="36" rx="18" fill="#312e81" stroke="#6366f1" stroke-width="1.5"/>
  <text x="1064" y="90" text-anchor="middle" font-family="Consolas, monospace" font-size="15" font-weight="700" fill="#c7d2fe">${escapeXml(slide.citationTag || "[Overview]")}</text>

  <!-- Slide badge -->
  <rect x="88" y="114" width="230" height="28" rx="14" fill="#064e3b" stroke="#10b981" stroke-width="1"/>
  <text x="203" y="133" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="#6ee7b7">SLIDE ${slide.index + 1} OF ${totalSlides} • ${escapeXml((slide.diagramType || "flow").toUpperCase())}</text>

  <!-- Title -->
  ${titleSvg}

  <!-- Bullets -->
  ${bulletsSvg}

  <!-- Subtitle box -->
  <rect x="88" y="604" width="1104" height="62" rx="14" fill="#020617" fill-opacity="0.88" stroke="#1e293b" stroke-width="1.5"/>
  ${subSvg}
</svg>`;
}

async function synthesizeSlideAudio(text, outMp3Path, languageMode) {
  // Try neural Edge TTS first
  try {
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
    const tts = new MsEdgeTTS();
    const voice = languageMode === "HINGLISH" ? "en-IN-NeerjaNeural" : "en-IN-PrabhatNeural";
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = await tts.toStream(text);
    const chunks = [];
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("TTS timeout")), 12000);
      audioStream.on("data", (c) => chunks.push(c));
      audioStream.on("end", () => {
        clearTimeout(timer);
        resolve();
      });
      audioStream.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    const buf = Buffer.concat(chunks);
    if (buf.length > 500) {
      await writeFile(outMp3Path, buf);
      return { usedTts: true };
    }
  } catch {
    // Fallback cleanly to deterministic FFmpeg audio track if offline / blocked
  }

  // Offline fallback: generate soft 5s silent/ambient AAC-compatible MP3 via FFmpeg
  await execFileAsync(ffmpegPath, [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "anullsrc=r=24000:cl=mono",
    "-t",
    "5",
    "-q:a",
    "6",
    outMp3Path,
  ]);
  return { usedTts: false };
}

export async function renderEpisodeMp4(job) {
  const {
    bookProjectId,
    episodeNumber,
    projectTitle,
    episodeTitle,
    languageMode,
    slides,
    outDir,
    totalPages,
  } = job;

  const epDir = path.join(outDir, bookProjectId, `ep-${episodeNumber}`);
  await mkdir(epDir, { recursive: true });
  const statusPath = path.join(epDir, "status.json");

  const writeStatus = async (patch) => {
    await writeFile(
      statusPath,
      JSON.stringify(
        {
          bookProjectId,
          episodeNumber,
          totalPages,
          updatedAt: new Date().toISOString(),
          ...patch,
        },
        null,
        2
      ),
      "utf-8"
    );
  };

  try {
    await writeStatus({ status: "RENDERING", stage: "Generating slide PNGs & narration audio" });

    const segmentPaths = [];
    let ttsSlidesCount = 0;

    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      const pngPath = path.join(epDir, `slide-${i}.png`);
      const audioPath = path.join(epDir, `narration-${i}.mp3`);
      const segPath = path.join(epDir, `segment-${i}.mp4`);

      // 1. Render slide PNG via SVG -> Sharp
      const svg = buildSlideSvg({
        projectTitle,
        episodeNumber,
        episodeTitle,
        slide: { ...slide, index: i },
        totalSlides: slides.length,
        languageMode,
      });
      await sharp(Buffer.from(svg)).png().toFile(pngPath);

      // 2. Generate spoken narration MP3
      const narrationText =
        languageMode === "HINGLISH" ? slide.narrationHi : slide.narrationEn;
      const ttsRes = await synthesizeSlideAudio(narrationText, audioPath, languageMode);
      if (ttsRes.usedTts) ttsSlidesCount += 1;

      // 3. Mux PNG + MP3 into an H.264/AAC MP4 segment
      await execFileAsync(ffmpegPath, [
        "-y",
        "-loop",
        "1",
        "-i",
        pngPath,
        "-i",
        audioPath,
        "-c:v",
        "libx264",
        "-tune",
        "stillimage",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "24",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-shortest",
        segPath,
      ]);

      segmentPaths.push(segPath);
    }

    await writeStatus({ status: "RENDERING", stage: "Concatenating segments into episode.mp4" });

    const concatListPath = path.join(epDir, "segments.txt");
    await writeFile(
      concatListPath,
      segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
      "utf-8"
    );

    const mp4Path = path.join(epDir, "episode.mp4");
    await execFileAsync(ffmpegPath, [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatListPath,
      "-c",
      "copy",
      "-movflags",
      "+faststart",
      mp4Path,
    ]);

    const mp3Path = path.join(epDir, "summary.mp3");
    await execFileAsync(ffmpegPath, [
      "-y",
      "-i",
      mp4Path,
      "-vn",
      "-c:a",
      "libmp3lame",
      "-q:a",
      "4",
      mp3Path,
    ]);

    const info = await stat(mp4Path);
    const result = {
      status: "COMPLETED",
      stage: "Done",
      mp4Path,
      mp3Path,
      mp4Url: `/renders/${bookProjectId}/ep-${episodeNumber}/episode.mp4`,
      mp3Url: `/renders/${bookProjectId}/ep-${episodeNumber}/summary.mp3`,
      fileSizeBytes: info.size,
      ttsSlidesCount,
      slideCount: slides.length,
    };
    await writeStatus(result);
    return result;
  } catch (err) {
    const fail = {
      status: "FAILED",
      error: err instanceof Error ? err.message : "FFmpeg render failed",
    };
    await writeStatus(fail);
    throw err;
  }
}

// CLI Entrypoint
const args = process.argv.slice(2);
if (args.includes("--serve")) {
  const port = Number(process.env.PORT || 4100);
  const rendersRoot = path.resolve(process.env.RENDERS_DIR || path.join(process.cwd(), "public", "renders"));

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", `http://localhost:${port}`);

    if (req.method === "GET" && reqUrl.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, ffmpegPath }));
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/status") {
      const bookProjectId = reqUrl.searchParams.get("bookProjectId");
      const episodeNumber = Number(reqUrl.searchParams.get("episodeNumber") || "1");
      if (!bookProjectId) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "bookProjectId is required" }));
        return;
      }
      const epDir = path.join(rendersRoot, bookProjectId, `ep-${episodeNumber}`);
      const statusPath = path.join(epDir, "status.json");
      const mp4Path = path.join(epDir, "episode.mp4");
      try {
        const raw = await readFile(statusPath, "utf-8");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(raw);
      } catch {
        try {
          const info = await stat(mp4Path);
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              status: "COMPLETED",
              mp4Url: `/renders/${bookProjectId}/ep-${episodeNumber}/episode.mp4`,
              mp3Url: `/renders/${bookProjectId}/ep-${episodeNumber}/summary.mp3`,
              fileSizeBytes: info.size,
            })
          );
        } catch {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "NOT_STARTED" }));
        }
      }
      return;
    }

    if (req.method === "GET" && reqUrl.pathname.startsWith("/renders/")) {
      const rel = reqUrl.pathname.replace(/^\/renders\//, "");
      const filePath = path.resolve(rendersRoot, rel);
      if (!filePath.startsWith(rendersRoot)) {
        res.writeHead(403);
        res.end();
        return;
      }
      try {
        const info = await stat(filePath);
        const ext = path.extname(filePath).toLowerCase();
        const contentType =
          ext === ".mp4" ? "video/mp4" : ext === ".mp3" ? "audio/mpeg" : "application/octet-stream";
        res.writeHead(200, {
          "Content-Type": contentType,
          "Content-Length": info.size,
          "Access-Control-Allow-Origin": "*",
        });
        createReadStream(filePath).pipe(res);
      } catch {
        res.writeHead(404);
        res.end();
      }
      return;
    }

    if (req.method === "POST" && reqUrl.pathname === "/render") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        try {
          const job = JSON.parse(body);
          // On Render, always write into rendersRoot so /status and /renders/* find it
          job.outDir = rendersRoot;
          res.writeHead(202, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ queued: true }));
          void renderEpisodeMp4(job).catch((err) => console.error("Worker render error:", err));
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid JSON job" }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end();
  });
  server.listen(port, () => {
    console.log(`ProofGrid Video Worker listening on :${port} using ${ffmpegPath}`);
  });
} else if (args[0]) {
  const jobPath = path.resolve(args[0]);
  const raw = await readFile(jobPath, "utf-8");
  const job = JSON.parse(raw);
  const result = await renderEpisodeMp4(job);
  console.log(JSON.stringify(result, null, 2));
}
