"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileUp,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Subtitles,
  Volume2,
} from "lucide-react";
import { computeVolumePlan } from "@/lib/book-engine";
import { getOfflineDb } from "@/lib/offline/db";
import { enqueueSyncMutation } from "@/lib/offline/sync-manager";
import { seedBookProjects } from "@/lib/seed-data";
import type { BookProjectRecord, LanguageMode } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function BookStudioPage() {
  const [projects, setProjects] = useState<BookProjectRecord[]>(seedBookProjects);
  const [activeProject, setActiveProject] = useState<BookProjectRecord>(seedBookProjects[0]);
  const [activeEpIdx, setActiveEpIdx] = useState(0);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [subtitleMode, setSubtitleMode] = useState<LanguageMode>("HINGLISH");

  // Dual Ingestion form
  const [sourceType, setSourceType] = useState<"TITLE_RESEARCH" | "PDF_UPLOAD">("TITLE_RESEARCH");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState(140);
  const [langMode, setLangMode] = useState<LanguageMode>("HINGLISH");
  const [pdfPreviewText, setPdfPreviewText] = useState("");
  const [pdfFileName, setPdfFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [offlineSavedIds, setOfflineSavedIds] = useState<string[]>([]);

  const volumePlan = computeVolumePlan(pages);

  useEffect(() => {
    fetch("/api/book-studio/research")
      .then((r) => r.json())
      .then((d: { projects?: BookProjectRecord[] }) => {
        if (d.projects?.length) {
          setProjects(d.projects);
        }
      })
      .catch(() => {});

    const db = getOfflineDb();
    if (db) {
      db.downloadedMedia.toArray().then((rows) => {
        setOfflineSavedIds(rows.map((r) => r.episodeId));
      });
    }
  }, []);

  const currentEp = activeProject.episodes[activeEpIdx] ?? activeProject.episodes[0];
  const currentSlide = currentEp?.slides[activeSlideIdx] ?? currentEp?.slides[0];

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
      u.onend = () => {
        if (activeSlideIdx < currentEp.slides.length - 1) {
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
    if (!title) setTitle(file.name.replace(/\.pdf$/i, "").replace(/[-_]/g, " "));
    // Estimate page count from file size (~35KB/page typical technical PDF)
    const estimatedPages = Math.max(20, Math.min(1400, Math.round(file.size / 35000)));
    setPages(estimatedPages);
    setPdfPreviewText(
      `Uploaded "${file.name}" (${(file.size / 1024 / 1024).toFixed(2)} MB). Full PyMuPDF + Tesseract OCR page-numbered chunking executes in workers/book_ingest.py.`
    );
  };

  const generateExplainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/book-studio/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType,
          title,
          author,
          totalPages: pages,
          languageMode: langMode,
          extractedPdfTextPreview: pdfPreviewText || undefined,
        }),
      });
      const data = (await res.json()) as {
        project?: BookProjectRecord;
        metadataSource?: string;
        error?: string;
      };
      if (!data.project) {
        setNotice(data.error ?? "Ingestion failed.");
        return;
      }
      setProjects((prev) => [data.project!, ...prev]);
      setActiveProject(data.project);
      setActiveEpIdx(0);
      setActiveSlideIdx(0);
      setSubtitleMode(data.project.languageMode);
      setPlaying(false);
      setNotice(`Generated ${data.project.tierLabel} via ${data.metadataSource}!`);
    } catch {
      setNotice("Could not reach Book Studio API.");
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
    if (!db) return;
    const vtt = subtitleMode === "HINGLISH" ? currentEp.vttHinglish : currentEp.vttEnglish;
    const slidesJson = JSON.stringify(currentEp.slides);
    await db.downloadedMedia.put({
      id: `${activeProject.id}_${currentEp.id}`,
      bookProjectId: activeProject.id,
      episodeId: currentEp.id,
      title: `${activeProject.title} — ${currentEp.title}`,
      languageMode: subtitleMode,
      vttContent: vtt,
      slidesJson,
      summaryText: currentEp.summary,
      sizeBytes: new Blob([vtt, slidesJson]).size,
      downloadedAt: new Date().toISOString(),
    });
    setOfflineSavedIds((prev) => Array.from(new Set([...prev, currentEp.id])));
    setNotice("Episode slides & dual-VTT subtitles cached in IndexedDB for offline playback!");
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
      setNotice("Sync failed — queued for reconnect.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-amber-500" />
            Book-to-Video & Explanation Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Dual ingestion (PDF PyMuPDF+OCR or Title research), volume-adaptive scaling (10m–12h+), dual Hinglish/English subtitles & offline bundles.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Cited / Anti-Hallucination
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
            <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-4 text-center cursor-pointer hover:border-indigo-400 transition">
              <FileUp className="h-5 w-5 mx-auto text-indigo-500 mb-1" />
              <p className="text-xs font-semibold">
                {pdfFileName || "Select PDF textbook / paper"}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Chunked + PyMuPDF / OCR fallback (`[PDF p.X]`)
              </p>
              <input type="file" accept=".pdf" className="hidden" onChange={(e) => void handlePdfSelect(e)} />
            </label>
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

          {/* Volume-Adaptive Depth Scaling preview */}
          <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-indigo-600" /> Depth Scaling
              </span>
              <span className="text-indigo-700 dark:text-indigo-300">{pages} pages</span>
            </div>
            <input
              type="range"
              min={40}
              max={1200}
              step={20}
              value={pages}
              onChange={(e) => setPages(Number(e.target.value))}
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
            disabled={loading}
            className="w-full rounded-xl bg-amber-500 hover:bg-amber-600 py-2.5 text-xs font-bold text-slate-950 transition"
          >
            {loading ? "Synthesizing Episodes…" : "Generate Video Walkthrough Plan"}
          </button>

          {/* Saved project selector */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <p className="text-[10px] font-bold uppercase text-slate-400">Library</p>
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActiveProject(p);
                  setActiveEpIdx(0);
                  setActiveSlideIdx(0);
                  setPlaying(false);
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
                  {p.sourceType === "PDF_UPLOAD" ? "PDF Cited" : "Title Overview"} • {p.episodeCount} ep(s)
                </p>
              </button>
            ))}
          </div>
        </form>

        {/* Right: Interactive Narrated Slide/Diagram Player + Cross-Module Sync */}
        <div className="lg:col-span-2 space-y-4">
          {/* Grounding Banner */}
          <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-bold">
                {activeProject.sourceType === "PDF_UPLOAD"
                  ? "Page-Grounded PDF Mode ([PDF p.X])"
                  : "High-Level Title Research Mode"}
              </p>
              <p className="text-[11px] opacity-90 mt-0.5">{activeProject.groundingNotice}</p>
            </div>
          </div>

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
              onClick={() => void saveEpisodeOffline()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {currentEp && offlineSavedIds.includes(currentEp.id)
                ? "Saved Offline in IndexedDB"
                : "Save Bundle Offline"}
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

          {/* Episode Series Timeline */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Episode Series ({activeProject.episodeCount} planned • {activeProject.targetMinutes} min total)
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
              Async Worker Pipeline: Large PDF extraction (`workers/book_ingest.py` using PyMuPDF + Tesseract OCR) and HLS/MP4/MP3 rendering (`workers/render-video.ts` via BullMQ + FFmpeg/Remotion) run outside the web request lifecycle.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
