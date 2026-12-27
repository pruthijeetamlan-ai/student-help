/**
 * ProofGrid — FFmpeg / Remotion Video Rendering Orchestrator
 * Generates HLS (.m3u8), downloadable MP4, MP3 audio summary, and dual-language VTT subtitles
 * from a BookEpisode slide deck specification.
 */

import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface SlideRenderSpec {
  index: number;
  title: string;
  bullets: string[];
  narrationEn: string;
  narrationHi: string;
  citationTag: string;
  durationSec: number;
  diagramType: "flow" | "layers" | "comparison" | "timeline";
}

export interface RenderEpisodeInput {
  bookProjectId: string;
  episodeNumber: number;
  title: string;
  languageMode: "ENGLISH" | "HINGLISH";
  slides: SlideRenderSpec[];
  outDir: string;
}

export function buildDualVtt(slides: SlideRenderSpec[], lang: "ENGLISH" | "HINGLISH"): string {
  const fmt = (s: number) => {
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = Math.floor(s % 60);
    const ms = Math.floor((s % 1) * 1000);
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
  };

  let cursor = 0;
  const lines = ["WEBVTT", ""];
  slides.forEach((slide, i) => {
    const start = fmt(cursor);
    const end = fmt(cursor + slide.durationSec);
    lines.push(`${i + 1}`);
    lines.push(`${start} --> ${end}`);
    if (lang === "HINGLISH") {
      lines.push(`[HI-EN] ${slide.narrationHi} ${slide.citationTag}`);
      lines.push(`[EN] ${slide.narrationEn}`);
    } else {
      lines.push(`${slide.narrationEn} ${slide.citationTag}`);
    }
    lines.push("");
    cursor += slide.durationSec;
  });
  return lines.join("\n");
}

/**
 * Generates FFmpeg command plan for HLS segmentation + MP4/MP3 output.
 * Executes FFmpeg only when explicitly run on a worker machine with FFmpeg installed.
 */
export async function prepareEpisodeAssets(input: RenderEpisodeInput) {
  const episodeDir = path.join(input.outDir, input.bookProjectId, `ep-${input.episodeNumber}`);
  await mkdir(episodeDir, { recursive: true });

  const vttEn = buildDualVtt(input.slides, "ENGLISH");
  const vttHi = buildDualVtt(input.slides, "HINGLISH");
  const manifestJson = {
    bookProjectId: input.bookProjectId,
    episodeNumber: input.episodeNumber,
    title: input.title,
    languageMode: input.languageMode,
    totalDurationSec: input.slides.reduce((a, b) => a + b.durationSec, 0),
    slides: input.slides,
    ffmpegCommands: {
      mp4FromFrames: `ffmpeg -y -f concat -safe 0 -i slides.txt -i narration.mp3 -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest episode.mp4`,
      hlsPackage: `ffmpeg -y -i episode.mp4 -codec: copy -start_number 0 -hls_time 6 -hls_list_size 0 -f hls stream.m3u8`,
      mp3Extract: `ffmpeg -y -i episode.mp4 -vn -c:a libmp3lame -q:a 4 summary.mp3`,
    },
  };

  await writeFile(path.join(episodeDir, "subtitles.en.vtt"), vttEn, "utf-8");
  await writeFile(path.join(episodeDir, "subtitles.hinglish.vtt"), vttHi, "utf-8");
  await writeFile(path.join(episodeDir, "remotion-spec.json"), JSON.stringify(manifestJson, null, 2), "utf-8");

  return { episodeDir, vttEn, vttHi, manifestJson };
}

export async function probeFfmpegAvailable(): Promise<boolean> {
  try {
    await execFileAsync("ffmpeg", ["-version"]);
    return true;
  } catch {
    return false;
  }
}
