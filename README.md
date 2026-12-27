# ProofGrid — Off-Campus Proof-of-Work Platform (PWA)

Mobile-first, offline-capable full-stack platform helping **non-IIT engineering students** compete for top off-campus internships, hackathons, and GSoC through verifiable proof-of-work.

## Core Modules

| Route | Module | Key Capabilities |
| --- | --- | --- |
| `/` | Command Center | Live readiness score, urgent deadlines, pinned hackathons, offline sync status |
| `/jobs` | Verified Off-Campus Jobs | SDE, AI/Data, Security, IT/Cloud, Growth (strictly excludes medical/healthcare), year filters, eligibility match %, Kanban tracker, auto-filled Cold-DM templates |
| `/roadmaps` | Career Roadmaps | Years 1–4 skill milestones & PoW benchmarks synced live with `/jobs` & pinned hackathons |
| `/opensource` | Open-Source & Hackathons | Beginner/GSoC repo matching, GitHub webhook PR logging (`POST /api/webhooks/github`), team-matching lobbies |
| `/mentorship` | Peer Reviews & Micro-Mentorship | Rubric-based resume/project/repo reviews with reputation scores + bookable 20–30m alumni slots |
| `/portfolio/[username]` | Public Proof-of-Work URL | Recruiter-ready shareable URL aggregating merged PRs, peer badges, mentor endorsements & milestones (print/PDF ready) |
| `/chat` (+ Global Drawer) | Hinglish & English AI Copilot | Code-switches between English & Romanized Hinglish with strict anti-hallucination guardrails (no fabricated deadlines) |
| `/mock-interview` | AI Mock Interview Studio | Pick from `/jobs` or paste/upload JD, strict Zod JSON requirement grounding (`[REQ-X]`), animated avatar + waveform + barge-in voice pipeline, Simple/Medium/High tiers, scorecard linked to `/roadmaps` gaps |
| `/book-studio` | Book-to-Video Studio | Dual ingestion (PDF PyMuPDF+OCR worker or live Open Library title research), volume-adaptive scaling (10–20m → 12h+), dual Hinglish/English VTT subtitles, offline IndexedDB saving, cross-module sync |

## Offline-First PWA Architecture

- **`public/manifest.json` & `public/icon.svg`**: Installable standalone PWA manifest.
- **`public/sw.js`**: Service Worker caching static routes (`StaleWhileRevalidate`), API reads (`NetworkFirst` fallback), and downloadable media summaries (`CacheFirst`), plus Background Sync triggers.
- **`src/lib/offline/db.ts`**: Dexie.js IndexedDB tables (`jobs`, `bookmarks`, `applications`, `roadmapProgress`, `hackathonPins`, `interviewTranscripts`, `downloadedMedia`, `chatHistory`, `bookProjects`, `sync_queue`).
- **`src/lib/offline/sync-manager.ts`**: Durable FIFO background sync queue drained idempotently via `POST /api/sync` on reconnect.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The app works out-of-the-box with built-in seed data and IndexedDB offline persistence even before provisioning PostgreSQL or Redis.

## Production Stack (PostgreSQL + pgvector, Redis/BullMQ, PyMuPDF/OCR, FFmpeg)

1. Start PostgreSQL (`pgvector/pgvector:pg16`) and Redis:
   ```bash
   docker compose -f workers/docker-compose.yml up -d
   ```
2. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `REDIS_URL`, `GITHUB_WEBHOOK_SECRET`, and optional voice/LLM API keys.
3. Push schema & seed:
   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
4. Run Python PDF ingestion worker (PyMuPDF + Tesseract OCR fallback + page-numbered chunking):
   ```bash
   pip install -r workers/requirements.txt
   python workers/book_ingest.py path/to/textbook.pdf output_chunks.json
   ```
5. Async BullMQ queues & Remotion/FFmpeg HLS/MP4/MP3/VTT orchestrators live in `workers/queue.ts` and `workers/render-video.ts`.
