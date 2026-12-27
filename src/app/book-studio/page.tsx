"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FileUp,
  HardDriveDownload,
  Layers,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Subtitles,
  Trash2,
  Video,
  Volume2,
} from "lucide-react";
import { computeVolumePlan, generateBookProject } from "@/lib/book-engine";
import { type DownloadedMediaItem, getOfflineDb } from "@/lib/offline/db";
import { enqueueSyncMutation } from "@/lib/offline/sync-manager";
import { inspectPdfBytes } from "@/lib/pdf-utils";
import { seedBookProjects } from "@/lib/seed-data";
import type { BookEpisode, BookProjectRecord, BookSlide, LanguageMode } from "@/lib/types";
import { cn } from "@/lib/utils";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BookStudioPage() {
  const [projects, setProjects] = useState<BookProjectRecord[]>(seedBookProjects);
  const [activeProject, setActiveProject] = useState<BookProjectRecord>(seedBookProjects[0]);
  const [activeEpIdx, setActiveEpIdx] = useState(0);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [subtitleMode, setSubtitleMode] = useState<LanguageMode>("HINGLISH");
  const [playingOfflineBanner, setPlayingOfflineBanner] = useState<string | null>(null);

  // Offline Library (real list from IndexedDB)
  const [offlineItems, setOfflineItems] = useState<DownloadedMediaItem[]>([]);
  const [offlineLoading, setOfflineLoading] = useState(true);

  // Dual Ingestion form
  const [sourceType, setSourceType] = useState<"TITLE_RESEARCH" | "PDF_UPLOAD">("TITLE_RESEARCH");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState(140);
  const [exactPdfDetected, setExactPdfDetected] = useState(false);
  const [pdfInspecting, setPdfInspecting] = useState(false);
  const [pdfMetaNote, setPdfMetaNote] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [langMode, setLangMode] = useState<LanguageMode>("HINGLISH");
  const [pdfPreviewText, setPdfPreviewText] = useState("");
  const [pdfFileName, setPdfFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [renderJob, setRenderJob] = useState<{
    status: "NOT_STARTED" | "QUEUED" | "RENDERING" | "COMPLETED" | "FAILED";
    stage?: string;
    mp4Url?: string;
    mp3Url?: string;
    fileSizeBytes?: number;
    error?: string;
  }>({ status: "NOT_STARTED" });

  const volumePlan = computeVolumePlan(pages);
  const offlineSavedIds = offlineItems.map((r) => r.episodeId);

  const refreshOfflineLibrary = async () => {
    const db = getOfflineDb();
    if (!db) {
      setOfflineLoading(false);
      return;
    }
    try {
      const rows = await db.downloadedMedia.orderBy("downloadedAt").reverse().toArray();
      setOfflineItems(rows);
    } finally {
      setOfflineLoading(false);
    }
  };

  // Load saved projects (server + IndexedDB merge) and full offline media list
  useEffect(() => {
    let active = true;

    const loadAll = async () => {
      const db = getOfflineDb();
      let localProjects: BookProjectRecord[] = [];
      if (db) {
        try {
          localProjects = await db.bookProjects.orderBy("createdAt").reverse().toArray();
          const mediaRows = await db.downloadedMedia.orderBy("downloadedAt").reverse().toArray();
          if (active) {
            setOfflineItems(mediaRows);
            setOfflineLoading(false);
          }
        } catch {
          if (active) setOfflineLoading(false);
        }
      } else if (active) {
        setOfflineLoading(false);
      }

      const mergeProjects = (serverList: BookProjectRecord[]) => {
        const seen = new Set<string>();
        const merged: BookProjectRecord[] = [];
        for (const p of [...localProjects, ...serverList, ...seedBookProjects]) {
          if (!seen.has(p.id)) {
            seen.add(p.id);
            merged.push(p);
          }
        }
        return merged;
      };

      if (localProjects.length > 0 && active) {
        setProjects(mergeProjects([]));
      }

      try {
        const res = await fetch("/api/book-studio/research");
        if (res.ok) {
          const d = (await res.json()) as { projects?: BookProjectRecord[] };
          if (active && d.projects?.length) {
            setProjects(mergeProjects(d.projects));
          }
        }
      } catch {
        /* offline: keep IndexedDB + seed projects */
      }
    };

    void loadAll();
    return () => {
      active = false;
    };
  }, []);

  const currentEp = activeProject.episodes[activeEpIdx] ?? activeProject.episodes[0];
  const currentSlide = currentEp?.slides[activeSlideIdx] ?? currentEp?.slides[0];

  const [pollTick, setPollTick] = useState(0);

  // Check & poll background MP4 render status for the active episode
  useEffect(() => {
    if (!currentEp) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/book-studio/render?bookProjectId=${encodeURIComponent(activeProject.id)}&episodeNumber=${currentEp.episodeNumber}`
        );
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          if (active) {
            setRenderJob({
              status: "FAILED",
              error: errData.error ?? `Status check failed (HTTP ${res.status})`,
            });
          }
          return;
        }
        const data = (await res.json()) as typeof renderJob;
        if (!active) return;
        setRenderJob((prev) => {
          // If we just queued an external render and Vercel's local disk has no status.json yet,
          // keep showing the queued state until polling times out or completes.
          if (data.status === "NOT_STARTED" && prev.status === "QUEUED") {
            return prev;
          }
          return data;
        });
        if (data.status === "QUEUED" || data.status === "RENDERING") {
          timer = setTimeout(() => void checkStatus(), 2000);
        }
      } catch (err) {
        if (active) {
          setRenderJob({
            status: "FAILED",
            error: err instanceof Error ? err.message : "Network error checking render status.",
          });
        }
      }
    };

    void checkStatus();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [activeProject.id, currentEp, pollTick]);

  const startMp4Render = async () => {
    if (!currentEp) return;
    setRenderJob({ status: "QUEUED", stage: "Submitting background worker job…" });
    try {
      const res = await fetch("/api/book-studio/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookProjectId: activeProject.id,
          episodeNumber: currentEp.episodeNumber,
          projectTitle: activeProject.title,
          episodeTitle: currentEp.title,
          totalPages: activeProject.totalPages,
          languageMode: subtitleMode,
          slides: currentEp.slides,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        error?: string;
        mode?: string;
      };
      if (!res.ok) {
        setRenderJob({
          status: "FAILED",
          error: data.error ?? `Render failed (HTTP ${res.status})`,
        });
        return;
      }
      setRenderJob({
        status: "QUEUED",
        stage:
          data.mode === "external-worker"
            ? "Dispatched to Render video worker…"
            : "Background FFmpeg worker running…",
      });
      setPollTick((t) => t + 1);
    } catch (err) {
      setRenderJob({
        status: "FAILED",
        error: err instanceof Error ? err.message : "Could not reach render API.",
      });
    }
  };

  // Narration playback via Web Speech API
  useEffect(() => {
    if (!playing || !currentSlide) return;
    const text =
      subtitleMode === "HINGLISH" ? currentSlide.narrationHi : currentSlide.narrationEn;

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = subtitleMode === "HINGLISH" ? "hi-IN" : "en-IN";
      u.rate = 1.0;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        subtitleMode === "HINGLISH"
          ? voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ||
            voices.find((v) => v.lang.toLowerCase().startsWith("en-in"))
          : voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ||
            voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (preferred) u.voice = preferred;
      u.onend = () => {
        if (currentEp && activeSlideIdx < currentEp.slides.length - 1) {
          setActiveSlideIdx((i) => i + 1);
        } else {
          setPlaying(false);
        }
      };
      window.speechSynthesis.speak(u);
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [playing, activeSlideIdx, subtitleMode, currentSlide, currentEp]);

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfFileName(file.name);
    setSourceType("PDF_UPLOAD");
    setPdfError(null);
    setPdfMetaNote(null);
    setExactPdfDetected(false);
    setPdfInspecting(true);

    if (!title) {
      setTitle(file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim());
    }

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const info = await inspectPdfBytes(bytes, file.name);
      // Use the exact real page count everywhere — never estimate from file size.
      setPages(info.pageCount);
      setExactPdfDetected(true);
      setPdfPreviewText(info.sampleTextPreview);
      const sizeMb = (file.size / 1024 / 1024).toFixed(2);
      setPdfMetaNote(
        info.needsOcrEstimate
          ? `Exact count: ${info.pageCount} pages (${sizeMb} MB, ${info.method}) • Scanned pages detected — OCR fallback queued for full extraction.`
          : `Exact count: ${info.pageCount} pages (${sizeMb} MB, ${info.method}) • Embedded text detected.`
      );
    } catch {
      setPdfError("Could not read PDF structure. Please check the file or enter the exact page count below.");
    } finally {
      setPdfInspecting(false);
    }
  };

  const generateExplainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    setNotice(null);
    setPlayingOfflineBanner(null);

    const safePages = Math.max(1, Math.round(pages));

    try {
      let created: BookProjectRecord | null = null;
      let metadataSource = "Offline Generator";

      try {
        const res = await fetch("/api/book-studio/research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceType,
            title: title.trim(),
            author: author.trim(),
            totalPages: safePages,
            languageMode: langMode,
            extractedPdfTextPreview: pdfPreviewText || undefined,
          }),
        });
        const data = (await res.json()) as {
          project?: BookProjectRecord;
          metadataSource?: string;
          error?: string;
        };
        if (res.ok && data.project) {
          created = { ...data.project, totalPages: safePages };
          metadataSource = data.metadataSource ?? metadataSource;
        } else if (!res.ok) {
          setNotice(data.error ?? "Ingestion failed.");
          return;
        }
      } catch {
        // Offline fallback: generate locally so Book Studio keeps working without network
        created = generateBookProject({
          title: title.trim(),
          author: author.trim() || "Local PDF",
          sourceType,
          totalPages: safePages,
          languageMode: langMode,
          extractedPdfTextPreview: pdfPreviewText || undefined,
        });
        metadataSource = "Offline Local Engine";
      }

      if (!created) return;

      const db = getOfflineDb();
      if (db) {
        await db.bookProjects.put(created);
      }

      setProjects((prev) => [created!, ...prev.filter((p) => p.id !== created!.id)]);
      setActiveProject(created);
      setActiveEpIdx(0);
      setActiveSlideIdx(0);
      setSubtitleMode(created.languageMode);
      setPlaying(false);
      setNotice(
        `Generated ${created.tierLabel} for ${created.totalPages} exact pages via ${metadataSource}.`
      );
    } finally {
      setLoading(false);
    }
  };

  const downloadFile = (filename: string, content: string, mime = "text/plain") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveEpisodeOffline = async () => {
    if (!currentEp) return;
    const db = getOfflineDb();
    if (!db) {
      setNotice("IndexedDB is unavailable in this browser context.");
      return;
    }

    const vttEn = currentEp.vttEnglish;
    const vttHi = currentEp.vttHinglish;
    const vttPrimary = subtitleMode === "HINGLISH" ? vttHi : vttEn;
    const slidesJson = JSON.stringify(currentEp.slides);

    const record: DownloadedMediaItem = {
      id: `${activeProject.id}_${currentEp.id}`,
      bookProjectId: activeProject.id,
      episodeId: currentEp.id,
      episodeNumber: currentEp.episodeNumber,
      durationMin: currentEp.durationMin,
      pageRange: currentEp.pageRange,
      totalPages: activeProject.totalPages,
      sourceType: activeProject.sourceType,
      groundingNotice: activeProject.groundingNotice,
      title: `${activeProject.title} — Ep ${currentEp.episodeNumber}: ${currentEp.title}`,
      languageMode: subtitleMode,
      vttContent: vttPrimary,
      vttEnglish: vttEn,
      vttHinglish: vttHi,
      slidesJson,
      summaryText: currentEp.summary,
      sizeBytes: new Blob([vttEn, vttHi, slidesJson, currentEp.summary]).size,
      downloadedAt: new Date().toISOString(),
    };

    await db.bookProjects.put(activeProject);
    await db.downloadedMedia.put(record);
    await refreshOfflineLibrary();
    setNotice(`Saved "${record.title}" to your Offline Library — playable anytime without internet!`);
  };

  const playOfflineItem = (item: DownloadedMediaItem) => {
    let parsedSlides: BookSlide[] = [];
    try {
      parsedSlides = JSON.parse(item.slidesJson) as BookSlide[];
    } catch {
      parsedSlides = [];
    }

    const offlineEpisode: BookEpisode = {
      id: item.episodeId,
      episodeNumber: item.episodeNumber ?? 1,
      title: item.title.includes("—") ? item.title.split("—").slice(1).join("—").trim() : item.title,
      durationMin: item.durationMin ?? 15,
      pageRange: item.pageRange ?? null,
      summary: item.summaryText,
      slides:
        parsedSlides.length > 0
          ? parsedSlides
          : [
              {
                index: 0,
                title: item.title,
                bullets: [item.summaryText],
                narrationEn: item.summaryText,
                narrationHi: item.summaryText,
                citationTag: item.pageRange ? `[PDF ${item.pageRange}]` : "[Offline Bundle]",
                durationSec: 40,
                diagramType: "flow",
              },
            ],
      vttEnglish: item.vttEnglish ?? item.vttContent,
      vttHinglish: item.vttHinglish ?? item.vttContent,
    };

    const existingProject = projects.find((p) => p.id === item.bookProjectId);
    const offlineProject: BookProjectRecord = existingProject
      ? { ...existingProject }
      : {
          id: item.bookProjectId,
          title: item.title.split("—")[0]?.trim() || item.title,
          author: "Offline Library",
          sourceType: item.sourceType ?? "TITLE_RESEARCH",
          totalPages: item.totalPages ?? 120,
          languageMode: item.languageMode,
          tierLabel: `Offline Episode (${offlineEpisode.durationMin} min)`,
          targetMinutes: offlineEpisode.durationMin,
          episodeCount: 1,
          strategy: "Loaded from IndexedDB Offline Library",
          status: "COMPLETED",
          groundingNotice:
            item.groundingNotice ??
            "Playing locally cached slide deck & dual subtitles from IndexedDB.",
          extractedConcepts: [],
          syncedModules: [],
          episodes: [offlineEpisode],
          createdAt: item.downloadedAt,
        };

    const epIdx = offlineProject.episodes.findIndex((e) => e.id === offlineEpisode.id);
    if (epIdx === -1) {
      offlineProject.episodes = [offlineEpisode, ...offlineProject.episodes];
      setActiveEpIdx(0);
    } else {
      setActiveEpIdx(epIdx);
    }

    setActiveProject(offlineProject);
    setActiveSlideIdx(0);
    setSubtitleMode(item.languageMode);
    setPlayingOfflineBanner(`Playing offline from IndexedDB: ${item.title}`);
    setPlaying(true);
  };

  const deleteOfflineItem = async (id: string) => {
    const db = getOfflineDb();
    if (!db) return;
    await db.downloadedMedia.delete(id);
    await refreshOfflineLibrary();
    setNotice("Removed episode from Offline Library.");
  };

  const syncCrossModule = async () => {
    const modules: Array<"roadmaps" | "chat" | "mock-interview"> = [
      "roadmaps",
      "chat",
      "mock-interview",
    ];
    try {
      const res = await fetch("/api/book-studio/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: activeProject.id,
          title: activeProject.title,
          concepts: activeProject.extractedConcepts,
          sourceType: activeProject.sourceType,
          modules,
        }),
      });
      if (res.ok) {
        const updated = { ...activeProject, syncedModules: modules };
        setActiveProject(updated);
        setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        await enqueueSyncMutation("BOOK_SYNC", { bookId: activeProject.id, modules });
        setNotice("Synced extracted concepts to /roadmaps, /chat RAG, and /mock-interview!");
      }
    } catch {
      setNotice("Offline: queued cross-module sync for reconnect.");
      await enqueueSyncMutation("BOOK_SYNC", { bookId: activeProject.id, modules });
    }
  };

  const sliderMax = Math.max(1500, Math.ceil(pages / 100) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-amber-500" />
            Book-to-Video & Explanation Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Exact PDF page counting (OCR-flagged for scanned docs), volume-adaptive scaling, dual Hinglish/English subtitles & full Offline Library.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Exact Page Count & Cited
        </span>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Dual Ingestion Form */}
        <form
          onSubmit={(e) => void generateExplainer(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 h-fit"
        >
          <h2 className="text-sm font-bold">New Book Explainer</h2>

          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setSourceType("TITLE_RESEARCH")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-semibold inline-flex items-center justify-center gap-1 transition",
                sourceType === "TITLE_RESEARCH" ? "bg-white dark:bg-slate-800 shadow-sm" : "text-slate-500"
              )}
            >
              <Search className="h-3.5 w-3.5" /> Title Research
            </button>
            <button
              type="button"
              onClick={() => setSourceType("PDF_UPLOAD")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-semibold inline-flex items-center justify-center gap-1 transition",
                sourceType === "PDF_UPLOAD" ? "bg-white dark:bg-slate-800 shadow-sm" : "text-slate-500"
              )}
            >
              <FileUp className="h-3.5 w-3.5" /> Large PDF
            </button>
          </div>

          {sourceType === "PDF_UPLOAD" && (
            <div className="space-y-2">
              <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-4 text-center cursor-pointer hover:border-indigo-400 transition">
                {pdfInspecting ? (
                  <Loader2 className="h-5 w-5 mx-auto text-indigo-500 mb-1 animate-spin" />
                ) : (
                  <FileUp className="h-5 w-5 mx-auto text-indigo-500 mb-1" />
                )}
                <p className="text-xs font-semibold">
                  {pdfInspecting
                    ? "Counting every PDF page…"
                    : pdfFileName || "Select PDF textbook / paper"}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Reads real PDF page tree (not file size) • OCR flagged if scanned
                </p>
                <input type="file" accept=".pdf" className="hidden" onChange={(e) => void handlePdfSelect(e)} />
              </label>
              {pdfMetaNote && (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg px-2.5 py-1.5">
                  {pdfMetaNote}
                </p>
              )}
              {pdfError && (
                <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {pdfError}
                </p>
              )}
            </div>
          )}

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Book title (e.g. Clean Architecture, CLRS)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs outline-none focus:border-indigo-500"
          />
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Author (optional — auto-fetched via Open Library)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs outline-none focus:border-indigo-500"
          />

          {/* Volume-Adaptive Depth Scaling with exact page count */}
          <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-indigo-600" /> Depth Scaling
              </span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={pages}
                  onChange={(e) => {
                    setExactPdfDetected(false);
                    setPages(Math.max(1, Number(e.target.value) || 1));
                  }}
                  aria-label="Total pages"
                  className="w-16 rounded-md border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-right text-xs font-bold text-indigo-700 dark:text-indigo-300"
                />
                <span className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  pages{exactPdfDetected ? " (exact)" : ""}
                </span>
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={sliderMax}
              step={1}
              value={pages}
              onChange={(e) => {
                setExactPdfDetected(false);
                setPages(Number(e.target.value));
              }}
              className="w-full accent-indigo-600"
            />
            <p className="text-[11px] font-semibold">{volumePlan.tierLabel}</p>
            <p className="text-[10px] text-slate-600 dark:text-slate-400">
              {volumePlan.strategy}
            </p>
          </div>

          <div className="flex gap-1.5">
            {(["HINGLISH", "ENGLISH"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLangMode(m)}
                className={cn(
                  "flex-1 rounded-xl border py-2 text-xs font-bold transition",
                  langMode === m
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                )}
              >
                {m === "HINGLISH" ? "Hinglish + Dual VTT" : "English"}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || pdfInspecting}
            className="w-full rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 py-2.5 text-xs font-bold text-slate-950 transition"
          >
            {loading ? "Synthesizing Episodes…" : "Generate Video Walkthrough Plan"}
          </button>

          {/* Saved project selector */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <p className="text-[10px] font-bold uppercase text-slate-400">Project Library ({projects.length})</p>
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActiveProject(p);
                  setActiveEpIdx(0);
                  setActiveSlideIdx(0);
                  setPlaying(false);
                  setPlayingOfflineBanner(null);
                }}
                className={cn(
                  "w-full text-left rounded-lg px-2.5 py-2 text-xs transition",
                  activeProject.id === p.id
                    ? "bg-indigo-50 dark:bg-indigo-950/60 font-bold text-indigo-700 dark:text-indigo-300"
                    : "hover:bg-slate-100 dark:hover:bg-slate-800"
                )}
              >
                <p className="truncate">{p.title}</p>
                <p className="text-[10px] text-slate-500 font-normal">
                  {p.totalPages} pages • {p.sourceType === "PDF_UPLOAD" ? "PDF Cited" : "Overview"} • {p.episodeCount} ep(s)
                </p>
              </button>
            ))}
          </div>
        </form>

        {/* Right: Interactive Narrated Slide/Diagram Player + Offline Library */}
        <div className="lg:col-span-2 space-y-4">
          {/* Grounding Banner */}
          <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-bold">
                {activeProject.sourceType === "PDF_UPLOAD"
                  ? `Page-Grounded PDF Mode • ${activeProject.totalPages} pages`
                  : `High-Level Title Research Mode • ${activeProject.totalPages} pages`}
              </p>
              <p className="text-[11px] opacity-90 mt-0.5">{activeProject.groundingNotice}</p>
            </div>
          </div>

          {playingOfflineBanner && (
            <div className="rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-sky-200 flex items-center gap-2">
              <HardDriveDownload className="h-4 w-4 shrink-0" /> {playingOfflineBanner}
            </div>
          )}

          {/* Slide Player Stage */}
          {currentEp && currentSlide && (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white overflow-hidden shadow-xl">
              <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 text-xs">
                <span className="font-bold truncate">{currentEp.title}</span>
                <span className="shrink-0 rounded-full bg-indigo-500/20 border border-indigo-400/40 px-2.5 py-0.5 text-[10px] font-mono text-indigo-200">
                  {currentSlide.citationTag}
                </span>
              </div>

              {/* Visual Slide Canvas */}
              <div className="p-6 sm:p-8 min-h-[260px] flex flex-col justify-between bg-gradient-to-br from-slate-950 via-indigo-950/40 to-slate-900">
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <Sparkles className="h-3 w-3" /> Slide {activeSlideIdx + 1} / {currentEp.slides.length} • {currentSlide.diagramType.toUpperCase()}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {currentSlide.title}
                  </h3>
                  <ul className="space-y-2 text-sm text-slate-200">
                    {currentSlide.bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Dual Subtitles Overlay */}
                <div className="mt-6 rounded-xl bg-black/60 border border-white/10 p-3 text-center space-y-1">
                  {subtitleMode === "HINGLISH" ? (
                    <>
                      <p className="text-xs sm:text-sm font-medium text-amber-200">
                        {currentSlide.narrationHi}
                      </p>
                      <p className="text-[11px] text-slate-300">{currentSlide.narrationEn}</p>
                    </>
                  ) : (
                    <p className="text-xs sm:text-sm font-medium text-white">
                      {currentSlide.narrationEn}
                    </p>
                  )}
                </div>
              </div>

              {/* Player Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-slate-800 bg-slate-950">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-bold"
                  >
                    {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {playing ? "Pause Narration" : "Play Voice"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSubtitleMode((m) => (m === "HINGLISH" ? "ENGLISH" : "HINGLISH"))
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold"
                  >
                    <Subtitles className="h-3.5 w-3.5" /> {subtitleMode}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {currentEp.slides.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveSlideIdx(i)}
                      className={cn(
                        "h-2 rounded-full transition-all",
                        activeSlideIdx === i ? "w-6 bg-indigo-500" : "w-2 bg-slate-700"
                      )}
                      aria-label={`Slide ${i + 1}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Downloads & Offline Save */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void startMp4Render()}
              disabled={renderJob.status === "QUEUED" || renderJob.status === "RENDERING"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-slate-950 transition"
            >
              {renderJob.status === "QUEUED" || renderJob.status === "RENDERING" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Video className="h-3.5 w-3.5" />
              )}
              {renderJob.status === "QUEUED" || renderJob.status === "RENDERING"
                ? "Rendering MP4…"
                : renderJob.status === "COMPLETED"
                  ? "Re-render MP4"
                  : "Render Real MP4"}
            </button>
            <button
              type="button"
              onClick={() => void saveEpisodeOffline()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {currentEp && offlineSavedIds.includes(currentEp.id)
                ? "Saved in Offline Library ✓"
                : "Download to Offline Library"}
            </button>
            <button
              type="button"
              onClick={() =>
                currentEp &&
                downloadFile(
                  `${activeProject.id}_ep${currentEp.episodeNumber}_${subtitleMode.toLowerCase()}.vtt`,
                  subtitleMode === "HINGLISH" ? currentEp.vttHinglish : currentEp.vttEnglish,
                  "text/vtt"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> Download .VTT Subtitles
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  `${activeProject.id}_render_spec.json`,
                  JSON.stringify(activeProject, null, 2),
                  "application/json"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> Remotion/FFmpeg Spec
            </button>
            <button
              type="button"
              onClick={() => void syncCrossModule()}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync to Roadmaps + Chat + Mock
            </button>
          </div>

          {/* Rendered Real MP4 Video Player */}
          {renderJob.status !== "NOT_STARTED" && (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold flex items-center gap-2">
                  <Video className="h-4 w-4 text-amber-500" />
                  MP4 Video Output ({renderJob.status})
                </p>
                {renderJob.stage && (
                  <span className="text-[11px] text-slate-500">{renderJob.stage}</span>
                )}
              </div>

              {renderJob.status === "FAILED" && renderJob.error && (
                <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> {renderJob.error}
                </p>
              )}

              {renderJob.status === "COMPLETED" && renderJob.mp4Url && (
                <div className="space-y-2.5">
                  <video
                    controls
                    preload="metadata"
                    src={renderJob.mp4Url}
                    className="w-full rounded-xl bg-black aspect-video"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">
                      H.264/AAC MP4 • {renderJob.fileSizeBytes ? formatBytes(renderJob.fileSizeBytes) : "Ready"}
                    </span>
                    <div className="flex gap-2">
                      <a
                        href={renderJob.mp4Url}
                        download={`${activeProject.id}_ep${currentEp?.episodeNumber ?? 1}.mp4`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 font-semibold"
                      >
                        <Download className="h-3.5 w-3.5" /> Download MP4
                      </a>
                      {renderJob.mp3Url && (
                        <a
                          href={renderJob.mp3Url}
                          download={`${activeProject.id}_ep${currentEp?.episodeNumber ?? 1}.mp3`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold"
                        >
                          <Download className="h-3.5 w-3.5" /> Download MP3
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dedicated Offline Library Panel (BUG 1 FIX) */}
          <div className="rounded-2xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <HardDriveDownload className="h-4 w-4 text-sky-600" />
                Offline Library ({offlineItems.length})
              </h3>
              <button
                type="button"
                onClick={() => void refreshOfflineLibrary()}
                className="text-[11px] font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className="h-3 w-3" /> Refresh
              </button>
            </div>

            {offlineLoading ? (
              <p className="text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading cached episodes from IndexedDB…
              </p>
            ) : offlineItems.length === 0 ? (
              <p className="text-xs text-slate-500">
                No downloaded episodes yet. Click <strong>Download to Offline Library</strong> above to store slides, narration script, and dual-VTT subtitles in IndexedDB for offline playback.
              </p>
            ) : (
              <div className="space-y-2.5">
                {offlineItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {item.languageMode} • {formatBytes(item.sizeBytes)}
                        {item.totalPages ? ` • ${item.totalPages} pages` : ""}
                        {item.pageRange ? ` • ${item.pageRange}` : ""} • Saved{" "}
                        {new Date(item.downloadedAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => playOfflineItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-[11px] font-semibold"
                      >
                        <Play className="h-3 w-3" /> Play Offline
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            `${item.episodeId}_${item.languageMode.toLowerCase()}.vtt`,
                            item.vttContent,
                            "text/vtt"
                          )
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 text-slate-600 dark:text-slate-300"
                        title="Download cached VTT"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteOfflineItem(item.id)}
                        className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-1.5 text-rose-600 dark:text-rose-400"
                        title="Remove from Offline Library"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Episode Series Timeline */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Episode Series ({activeProject.totalPages} pages • {activeProject.episodeCount} planned • {activeProject.targetMinutes} min total)
              </h3>
              <span className="text-[11px] text-slate-500">
                Synced: {activeProject.syncedModules.length ? activeProject.syncedModules.join(", ") : "Not synced yet"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeProject.episodes.map((ep, idx) => (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => {
                    setActiveEpIdx(idx);
                    setActiveSlideIdx(0);
                    setPlaying(false);
                    setPlayingOfflineBanner(null);
                  }}
                  className={cn(
                    "text-left rounded-xl border p-3 transition",
                    idx === activeEpIdx
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                      : "border-slate-200 dark:border-slate-800 hover:border-indigo-400"
                  )}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>Episode {ep.episodeNumber}</span>
                    <span className="text-slate-500">{ep.durationMin}m {ep.pageRange ? `• ${ep.pageRange}` : ""}</span>
                  </div>
                  <p className="text-xs font-semibold mt-0.5 truncate">{ep.title}</p>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500">
              Full PDF OCR Pipeline: scanned pages are flagged automatically and processed end-to-end with exact <code className="font-mono">[PDF p.X]</code> citations via <code className="font-mono">workers/book_ingest.py</code> (PyMuPDF + Tesseract OCR).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
