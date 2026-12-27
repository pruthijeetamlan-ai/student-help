import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerStore } from "@/lib/store";
import { formatDeadlineLabel, formatVerifiedDate } from "@/lib/utils";

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(1600),
  language: z.enum(["auto", "en", "hi-en"]).default("auto"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional(),
});

const HINGLISH_HINTS = [
  "kya",
  "kaise",
  "mera",
  "meri",
  "bhai",
  "karna",
  "chahiye",
  "kab",
  "hai",
  "nahi",
  "batao",
  "yaar",
  "bhej",
  "hoga",
  "kaun",
  "kahan",
  "mil",
  "sakta",
  "karoon",
  "kitna",
  "aur",
];

function detectHinglish(text: string): boolean {
  const tokens = text.toLowerCase().split(/\s+/);
  return tokens.some((t) => HINGLISH_HINTS.includes(t.replace(/[^a-z]/g, "")));
}

function isPureGreeting(text: string): boolean {
  const clean = text.toLowerCase().replace(/[^a-z\s]/g, "").trim();
  return /^(hi|hello|hey|yo|hii|helo|namaste|sup|good morning|good evening|good afternoon)$/.test(
    clean
  );
}

const TECH_QA: Array<{
  terms: string[];
  en: string;
  hi: string;
  link?: { label: string; href: string };
}> = [
  {
    terms: ["b-tree", "btree", "lsm", "index", "indexing", "explain analyze"],
    en: "B-Trees (default in PostgreSQL) keep keys sorted for predictable read latency and range scans, while LSM-Trees buffer writes sequentially for very high write throughput (like logs or time-series). In interviews, explain both read/write amplification and show an `EXPLAIN ANALYZE` query speedup from a project.",
    hi: "B-Trees (PostgreSQL default) fast aur predictable reads ke liye best hain, jabki LSM-Trees sequential batching ki wajah se heavy writes fast handle karte hain (logs/time-series). Interview mein `EXPLAIN ANALYZE` ka ek before/after example dikhana strong signal deta hai.",
    link: { label: "Practice in Mock Interview", href: "/mock-interview" },
  },
  {
    terms: ["idempot", "webhook", "retry", "dead letter", "queue", "bullmq"],
    en: "Idempotency means processing the same request or webhook twice produces the same final state. Store a unique `eventId` / idempotency key with a DB unique constraint, ACK fast, process work in an async queue with exponential backoff retries, and route poison messages to a dead-letter queue.",
    hi: "Idempotency ka matlab hai agar same webhook ya request 2 baar aaye, tab bhi state ek hi baar update ho. DB mein unique `eventId` constraint lagao, async queue mein exponential backoff retry rakho, aur failing jobs ko dead-letter queue mein bhejo.",
  },
  {
    terms: ["redis", "cache", "caching", "ttl", "lru"],
    en: "Use Redis for hot, read-heavy data (sessions, rate-limit counters, API responses) with explicit TTLs. Always talk about cache-aside pattern, invalidation strategy on writes, and graceful fallback when Redis is unavailable.",
    hi: "Redis ko read-heavy hot data (sessions, rate limiting, frequent API results) ke liye TTL ke saath use karo. Interview mein cache-aside pattern, write pe invalidation, aur Redis down hone pe DB fallback zaroor mention karo.",
  },
  {
    terms: ["dsa", "leetcode", "algorithm", "array", "graph", "tree", "dp", "dynamic programming"],
    en: "Focus on patterns instead of memorizing problems: Two Pointers, Sliding Window, Hash Maps, Binary Search on Answer, BFS/DFS, Topological Sort, Heap, and 1D/2D DP. Aim for 120–150 deeply understood problems with written complexity notes alongside 2 shipped projects.",
    hi: "Questions ratne ki jagah patterns master karo: Two Pointers, Sliding Window, Hash Maps, Binary Search, BFS/DFS, Heaps, aur basic DP. 120–150 solid problems + 2 deployed proof-of-work projects off-campus ke liye strong combo hai.",
    link: { label: "View SDE Roadmap", href: "/roadmaps" },
  },
  {
    terms: ["resume", "cv", "ats", "cold dm", "referral", "linkedin", "email template"],
    en: "For non-IIT off-campus resumes, put Skills + Shipped Projects + Merged PRs above Education. Quantify impact (latency, users, tests, PR count), keep it to 1 page, and pair every application with a short 3–4 line referral DM linking your public portfolio URL.",
    hi: "Non-IIT resume mein Skills + Deployed Projects + Merged PRs ko college name se upar rakho. Impact quantify karo (latency, users, PR count), 1 page rakho, aur har apply ke baad 3–4 line ka crisp Cold-DM bhejo apne portfolio link ke saath.",
    link: { label: "Open Cold-DM Templates", href: "/jobs" },
  },
  {
    terms: ["docker", "kubernetes", "k8s", "ci/cd", "github actions", "terraform", "devops", "cloud"],
    en: "Start with multi-stage Dockerfiles to keep images small, Docker Compose for local Postgres/Redis, and GitHub Actions running lint/typecheck/tests on every PR. Once comfortable, build one small Terraform module and a Kubernetes Deployment with readiness/liveness probes.",
    hi: "Multi-stage Dockerfiles se start karo, local DB/Redis ke liye Docker Compose use karo, aur GitHub Actions mein har PR pe lint/test chalao. Uske baad ek Terraform setup aur K8s readiness/liveness probes wala project banao.",
    link: { label: "Cloud Track Roadmap", href: "/roadmaps" },
  },
  {
    terms: ["owasp", "xss", "sql injection", "sqli", "csrf", "ssrf", "tls", "oauth", "security", "ctf"],
    en: "For AppSec internships, know the OWASP Top 10 deeply (SQLi parameterized queries, XSS encoding/CSP, SSRF allowlists, IDOR authorization checks, HMAC webhook verification). Publish 4–5 ethical lab/CTF write-ups explaining both the exploit mechanism and the code fix.",
    hi: "AppSec internships ke liye OWASP Top 10 (SQLi, XSS, SSRF, IDOR, CSRF, OAuth flows) ke saath exact code fixes aane chahiye. 4–5 legal CTF/lab write-ups GitHub pe daalo jo attack aur remediation dono samjhaate hon.",
    link: { label: "Explore Security Jobs", href: "/jobs" },
  },
  {
    terms: ["rag", "pgvector", "embedding", "vector", "llm", "fine tune", "prompt"],
    en: "A strong RAG pipeline chunks documents with source metadata (like page numbers), combines keyword + vector retrieval (pgvector/hybrid), cites every claim back to retrieved chunks, and runs an eval script checking faithfulness and latency.",
    hi: "Achha RAG pipeline docs ko metadata (jaise page numbers) ke saath chunk karta hai, hybrid keyword + pgvector search karta hai, har answer mein exact source cite karta hai, aur faithfulness eval check rakhta hai.",
    link: { label: "Try Book Studio", href: "/book-studio" },
  },
  {
    terms: ["system design", "scalability", "load balancer", "sharding", "p99", "latency", "cap theorem"],
    en: "Structure system design answers clearly: 1) Clarify requirements & traffic scale, 2) Draw core API + data model, 3) Handle bottlenecks (caching, async queues, indexing, replication), and 4) Define failure modes, retries, and p99 latency alerts.",
    hi: "System design ko 4 steps mein bolo: 1) Requirements aur scale clarify karo, 2) API aur DB schema batao, 3) Caching, queues, indexing aur replication se bottlenecks solve karo, 4) Failure modes, retries aur p99 alerts define karo.",
  },
  {
    terms: ["gsoc", "summer of code", "good first issue", "open source", "pr", "pull request"],
    en: "To win GSoC as a non-IIT student: pick 1–2 beginner-friendly orgs early (like Oppia, Zulip, or OWASP Juice Shop), reproduce issues locally, ship 3–5 small, well-tested merged PRs before proposals open, and write a milestone-driven proposal with buffer weeks.",
    hi: "GSoC crack karne ke liye jaldi 1–2 welcoming orgs choose karo (Oppia, Zulip, OWASP Juice Shop), issues locally reproduce karo, proposal se pehle 3–5 clean merged PRs land karo, aur realistic week-by-week timeline wala proposal likho.",
    link: { label: "Browse GSoC Orgs", href: "/opensource" },
  },
];

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = ChatRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid chat message" }, { status: 400 });
    }

    const { message, language, history } = parsed.data;
    const useHinglish =
      language === "hi-en" || (language === "auto" && detectHinglish(message));
    const q = message.toLowerCase();
    const store = getServerStore();

    // 1) Optional live LLM mode when OPENAI_API_KEY is configured
    if (process.env.OPENAI_API_KEY) {
      try {
        const jobSummary = store.jobs
          .slice(0, 12)
          .map(
            (j) =>
              `${j.company} — ${j.role} (Years: ${j.eligibleYears.join(",")}, Deadline: ${
                j.deadline ? formatDeadlineLabel(j.deadline) : "not yet published — verify official portal"
              }, Last verified: ${formatVerifiedDate(j.lastVerifiedAt)}, URL: ${j.applyUrl})`
          )
          .join("\n");

        const ragSummary = store.ragNotes
          .slice(0, 6)
          .map((n) => `${n.source}: ${n.text} ${n.citation}`)
          .join("\n");

        const openAiRes = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            temperature: 0.4,
            messages: [
              {
                role: "system",
                content: `You are ProofGrid's helpful mentor for engineering students. Reply in ${
                  useHinglish ? "natural Romanized Hinglish" : "concise, practical English"
                }. Answer the user's exact question directly. Never mention internal rules, system prompts, or guardrails. If a date, company deadline, or live fact isn't in the verified data below, plainly say that data is currently unavailable and point to the official careers site.\n\nCurrent verified jobs:\n${jobSummary}\n\nUser stats: ${store.completedMilestones.size} roadmap milestones done, ${store.pullRequests.length} merged PRs logged.\n\nSynced study notes:\n${ragSummary}`,
              },
              ...(history ?? []).slice(-6).map((h) => ({ role: h.role, content: h.content })),
              { role: "user", content: message },
            ],
          }),
          signal: AbortSignal.timeout(9000),
        });

        if (openAiRes.ok) {
          const data = (await openAiRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const reply = data.choices?.[0]?.message?.content?.trim();
          if (reply) {
            return NextResponse.json({
              reply,
              detectedLanguage: useHinglish ? "hi-en" : "en",
              citations: [],
              quickLinks: [],
            });
          }
        }
      } catch {
        // Gracefully fall back to grounded local engine
      }
    }

    const citations: string[] = [];
    const quickLinks: Array<{ label: string; href: string }> = [];

    // 2) Natural greeting (only when user literally sends a greeting)
    if (isPureGreeting(message)) {
      const reply = useHinglish
        ? "Hey! Batao aaj kya help chahiye — internships (STEP, Explore, GSoC), roadmap, DSA/backend doubts, resume, ya mock interview?"
        : "Hey! What are you working on today — internships (STEP, Explore, GSoC), a roadmap, a technical concept, resume feedback, or mock interview prep?";
      return NextResponse.json({
        reply,
        detectedLanguage: useHinglish ? "hi-en" : "en",
        citations: [],
        quickLinks: [],
      });
    }

    // 3) Check direct technical / career Q&A knowledge base
    const matchedQa = TECH_QA.find((item) => item.terms.some((t) => q.includes(t)));

    // 4) Specific job/company/program query
    const matchedJobs = store.jobs.filter((j) => {
      const comp = j.company.toLowerCase();
      const role = j.role.toLowerCase();
      return (
        q.includes(comp.split(" ")[0]) ||
        (q.includes("step") && role.includes("step")) ||
        (q.includes("explore") && role.includes("explore")) ||
        (q.includes("gsoc") && j.programType === "GSOC") ||
        (q.includes("faang") && j.companyTier === "FAANG") ||
        (q.includes("ai") &&
          j.track === "AI_DATA" &&
          (q.includes("job") || q.includes("intern") || q.includes("role") || q.includes("deadline"))) ||
        (q.includes("security") &&
          j.track === "SECURITY" &&
          (q.includes("job") || q.includes("intern") || q.includes("deadline"))) ||
        (q.includes("cloud") &&
          j.track === "IT_CLOUD" &&
          (q.includes("job") || q.includes("intern") || q.includes("deadline")))
      );
    });

    const isJobOrDeadlineQuery =
      matchedJobs.length > 0 ||
      /\b(deadline|last date|internship|intern|job|opening|hiring|apply|stipend)\b/.test(q);

    if (isJobOrDeadlineQuery) {
      if (matchedJobs.length > 0) {
        const lines = matchedJobs.slice(0, 4).map((j) => {
          const dl = j.deadline
            ? formatDeadlineLabel(j.deadline)
            : j.deadlineNote || "Date not currently published — check official portal";
          citations.push(`${j.company} (${formatVerifiedDate(j.lastVerifiedAt)})`);
          return `• ${j.company} — ${j.role}\n  Eligibility: ${j.eligibilityText ?? `Yr ${j.eligibleYears.join(", ")}`} | Deadline: ${dl}\n  Official: ${j.applyUrl}`;
        });
        quickLinks.push({ label: "Open /jobs", href: "/jobs" });
        return NextResponse.json({
          reply: useHinglish
            ? `Yeh rahi verified details:\n\n${lines.join("\n\n")}`
            : `Here's what we currently have on record:\n\n${lines.join("\n\n")}`,
          detectedLanguage: useHinglish ? "hi-en" : "en",
          citations,
          quickLinks,
        });
      }

      const withDates = store.jobs
        .filter((j) => Boolean(j.deadline))
        .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
        .slice(0, 3);
      const upcomingText = withDates
        .map((j) => `• ${j.company} — ${j.role} (${formatDeadlineLabel(j.deadline)})`)
        .join("\n");
      quickLinks.push({ label: "Browse /jobs", href: "/jobs" });
      return NextResponse.json({
        reply: useHinglish
          ? `Mere paas us specific role ya company ki live deadline abhi available nahi hai, toh please official careers page par check karo.\n\nJo active listings abhi /jobs par track ho rahi hain:\n${upcomingText}`
          : `I don't have the live deadline for that specific company or role right now, so please check their official careers page directly.\n\nActive listings currently tracked on /jobs:\n${upcomingText}`,
        detectedLanguage: useHinglish ? "hi-en" : "en",
        citations: withDates.length ? ["Jobs Board"] : [],
        quickLinks,
      });
    }

    // 5) Answer matched technical / career Q&A directly
    if (matchedQa) {
      if (matchedQa.link) quickLinks.push(matchedQa.link);
      return NextResponse.json({
        reply: useHinglish ? matchedQa.hi : matchedQa.en,
        detectedLanguage: useHinglish ? "hi-en" : "en",
        citations: [],
        quickLinks,
      });
    }

    // 6) Mock interview help
    if (/\b(mock|interview|practice|voice|avatar)\b/.test(q)) {
      quickLinks.push({ label: "Open Mock Interview", href: "/mock-interview" });
      return NextResponse.json({
        reply: useHinglish
          ? "Mock Interview tab mein ab JD optional hai! Tum domain-only (AI/ML, Backend, SDE, Security, Cloud) choose kar sakte ho ya job pick kar sakte ho. Session end hone pe Selected/Rejected verdict, reasons, aur next learning steps milenge."
          : "In /mock-interview, a JD is now optional — you can pick a domain directly (AI/ML, Backend, SDE/DSA, Security, Cloud, or Product) or attach a job listing. At the end you'll get a Selected/Rejected verdict, clear reasons, and what to learn next.",
        detectedLanguage: useHinglish ? "hi-en" : "en",
        citations: [],
        quickLinks,
      });
    }

    // 7) Roadmap / progress status
    if (/\b(roadmap|progress|milestone|year|track|plan)\b/.test(q)) {
      const done = store.completedMilestones.size;
      const prs = store.pullRequests.length;
      quickLinks.push({ label: "Open /roadmaps", href: "/roadmaps" });
      return NextResponse.json({
        reply: useHinglish
          ? `Abhi tumhare ${done} roadmap milestones complete hain aur ${prs} merged PRs logged hain. Agar koi specific goal hai (jaise "Rust GSoC" ya "AI research intern"), toh /roadmaps ke search bar mein likho — custom roadmap ban jayega.`
          : `You have completed ${done} roadmap milestones and logged ${prs} merged PRs so far. For any custom target (like "Rust GSoC" or "AI/ML intern"), type it into the goal bar at the top of /roadmaps to generate a tailored plan.`,
        detectedLanguage: useHinglish ? "hi-en" : "en",
        citations: [],
        quickLinks,
      });
    }

    // 8) Book Studio / PDF / offline library questions
    if (/\b(book|pdf|video|offline|subtitle|vtt|download|pages|ocr)\b/.test(q)) {
      const matchNotes = store.ragNotes.filter((n) =>
        q.split(/\s+/).some((w) => w.length > 3 && n.text.toLowerCase().includes(w))
      );
      if (matchNotes.length > 0) {
        const bullets = matchNotes.slice(0, 3).map((n) => `• ${n.text} ${n.citation}`).join("\n");
        quickLinks.push({ label: "Open Book Studio", href: "/book-studio" });
        return NextResponse.json({
          reply: useHinglish
            ? `Tumhare synced Book Studio notes se:\n\n${bullets}`
            : `From your synced Book Studio notes:\n\n${bullets}`,
          detectedLanguage: useHinglish ? "hi-en" : "en",
          citations: matchNotes.slice(0, 3).map((n) => n.source),
          quickLinks,
        });
      }
      quickLinks.push({ label: "Open Book Studio", href: "/book-studio" });
      return NextResponse.json({
        reply: useHinglish
          ? "Book Studio mein PDF upload karte hi exact page count read hota hai (scanned PDFs pe OCR flag ke saath). Downloaded episodes Offline Library section mein save hote hain aur wahan se bina internet play ho sakte hain."
          : "Book Studio reads the exact page count directly from uploaded PDFs (flagging scanned pages for OCR). Episodes you download appear right inside the Offline Library section and play directly without an internet connection.",
        detectedLanguage: useHinglish ? "hi-en" : "en",
        citations: [],
        quickLinks,
      });
    }

    // 9) Login / account / sync questions
    if (/\b(login|sign in|signup|google|github|account|auth|save|sync|backup)\b/.test(q)) {
      return NextResponse.json({
        reply: useHinglish
          ? "Top bar mein Sign In button se Google ya GitHub se login kar sakte ho. Tumhara roadmap progress, bookmarks, applications, aur mock interview transcripts tumhare account ke saath alag save honge."
          : "Use the Sign In button in the top bar to connect with Google or GitHub. Your roadmap progress, bookmarks, applications, and mock interview transcripts are saved separately per account.",
        detectedLanguage: useHinglish ? "hi-en" : "en",
        citations: [],
        quickLinks: [],
      });
    }

    // 10) Honest, direct fallback when data isn't available (NO canned intro, NO internal rules)
    const topicHint = message.trim().slice(0, 80);
    return NextResponse.json({
      reply: useHinglish
        ? `Mujhe "${topicHint}" ke baare mein abhi live/verified information nahi mil rahi hai. Agar yeh kisi engineering concept, internship eligibility, roadmap, ya resume se related hai toh thoda aur context bhej do — main step-by-step madad karunga.`
        : `I don't currently have live information to answer "${topicHint}" accurately. If you're asking about an engineering concept, internship eligibility, a career roadmap, resume/cold DMs, or interview prep, share a bit more context and I'll help directly.`,
      detectedLanguage: useHinglish ? "hi-en" : "en",
      citations: [],
      quickLinks: [],
    });
  } catch {
    return NextResponse.json({ error: "Chat request failed" }, { status: 500 });
  }
}
