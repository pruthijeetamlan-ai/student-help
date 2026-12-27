import type { CandidateLevel, ParsedJDSchema } from "./types";

export interface DomainQuestion {
  id: string;
  topic: string;
  prompt: string;
  hint: string;
  beginnerExplanation: string;
  level: CandidateLevel;
  milestoneId?: string;
  milestoneTitle?: string;
}

export const INTERVIEW_DOMAINS = [
  "AI / ML",
  "SDE / DSA",
  "Backend Engineering",
  "Frontend & Web",
  "Cybersecurity",
  "Cloud & DevOps",
  "Product & Analytics",
] as const;

export type InterviewDomain = (typeof INTERVIEW_DOMAINS)[number];

const DOMAIN_QUESTION_BANK: Record<InterviewDomain, DomainQuestion[]> = {
  "AI / ML": [
    {
      id: "aiml_1",
      topic: "Overfitting vs Underfitting",
      prompt: "In your own words, what is overfitting in machine learning, and how would you detect and fix it?",
      hint: "Compare training accuracy vs validation accuracy, then name 2 fixes like regularization or more data.",
      beginnerExplanation: "Overfitting means a model memorizes training examples instead of learning patterns. It scores great on training data but poorly on unseen validation data. Fixes: simpler model, dropout/regularization, more data, or early stopping.",
      level: "Beginner",
      milestoneId: "ai_y2_ml",
      milestoneTitle: "Applied ML & Validation Rigor",
    },
    {
      id: "aiml_2",
      topic: "RAG Grounding",
      prompt: "You're building a chatbot over college PDFs and it keeps inventing facts. How would you redesign the RAG pipeline to eliminate hallucinations?",
      hint: "Mention chunking with page metadata, hybrid retrieval, citing exact sources, and refusing when retrieval confidence is low.",
      beginnerExplanation: "RAG retrieves relevant snippets from your documents before asking the LLM to answer. Tagging each chunk with page numbers and checking faithfulness stops the model from making up answers.",
      level: "Intermediate",
      milestoneId: "ai_y3_rag",
      milestoneTitle: "Vector Search (pgvector) & Anti-Hallucination RAG",
    },
    {
      id: "aiml_3",
      topic: "Precision vs Recall",
      prompt: "When evaluating a fraud-detection classifier on imbalanced data, why is accuracy misleading — and how do you balance precision vs recall?",
      hint: "Think about what happens if a model always predicts 'not fraud', and what a missed fraud vs false alarm costs.",
      beginnerExplanation: "If 99% of transactions are safe, always saying 'safe' gives 99% accuracy while catching 0 frauds! Recall measures how many real frauds you caught; Precision measures how many flagged ones were actually fraud.",
      level: "Beginner",
      milestoneId: "ai_y2_ml",
      milestoneTitle: "Applied ML & Validation Rigor",
    },
    {
      id: "aiml_4",
      topic: "Embeddings & Vector Search",
      prompt: "How do vector embeddings capture semantic similarity, and what indexing trade-off do you face with pgvector HNSW vs exact search?",
      hint: "Talk about cosine similarity and approximate nearest neighbor (ANN) speed vs recall trade-offs.",
      beginnerExplanation: "Embeddings turn text into lists of numbers so sentences with similar meaning sit close together. HNSW indexing searches much faster on large datasets at the cost of a tiny drop in exactness.",
      level: "Intermediate",
      milestoneId: "ai_y3_rag",
      milestoneTitle: "Vector Search (pgvector) & Anti-Hallucination RAG",
    },
    {
      id: "aiml_5",
      topic: "Data Leakage",
      prompt: "Give an example of subtle data leakage in a feature pipeline and how you'd guard against it in CI/CD.",
      hint: "Think about scaling/normalizing on the full dataset before train/test split, or leaking future timestamps.",
      beginnerExplanation: "Data leakage happens when information from the test set accidentally sneaks into training (like computing averages across the whole dataset before splitting). Always split first, then fit transforms only on training data.",
      level: "Advanced",
      milestoneId: "ai_y4_eval",
      milestoneTitle: "LLM Eval Harnesses & Serving Latency",
    },
    {
      id: "aiml_6",
      topic: "LLM Evaluation",
      prompt: "How would you design an automated evaluation harness before shipping a prompt or retrieval change to production?",
      hint: "Include a golden Q&A dataset, faithfulness/citation metrics, latency p95/p99, and regression thresholds.",
      beginnerExplanation: "An eval harness is like unit tests for AI: you keep a fixed set of real questions with expected answers/sources, run the updated pipeline, and compare accuracy and speed before deploying.",
      level: "Advanced",
      milestoneId: "ai_y4_eval",
      milestoneTitle: "LLM Eval Harnesses & Serving Latency",
    },
  ],
  "SDE / DSA": [
    {
      id: "sde_1",
      topic: "Hash Maps & Complexity",
      prompt: "How does a hash map achieve O(1) average lookup, and what happens when many keys collide?",
      hint: "Describe the hash function, bucket array, chaining/open addressing, and resizing/load factor.",
      beginnerExplanation: "A hash map uses a formula to turn a key into an array index for instant lookup. When two keys land on the same index (a collision), it stores them in a list or searches the next open slot.",
      level: "Beginner",
      milestoneId: "sde_y1_dsa",
      milestoneTitle: "Core Data Structures & Problem Solving",
    },
    {
      id: "sde_2",
      topic: "Sliding Window",
      prompt: "When would you choose a sliding window over a nested loop, and how do you know when to shrink the window?",
      hint: "Look for contiguous subarrays/substrings with a monotonic constraint.",
      beginnerExplanation: "Sliding window avoids re-checking the same elements twice on contiguous arrays or strings. You expand the right pointer to include items, and shrink the left pointer whenever a rule is violated.",
      level: "Beginner",
      milestoneId: "sde_y1_dsa",
      milestoneTitle: "Core Data Structures & Problem Solving",
    },
    {
      id: "sde_3",
      topic: "BFS vs DFS",
      prompt: "Contrast BFS and DFS for a graph problem. Which one guarantees the shortest path in an unweighted graph and why?",
      hint: "Queue vs stack/recursion, exploring level by level vs going deep first.",
      beginnerExplanation: "BFS uses a queue and explores layer by layer — so the first time it hits the target in an unweighted graph, it took the fewest steps. DFS uses recursion/stack to explore one full path before backtracking.",
      level: "Intermediate",
      milestoneId: "sde_y1_dsa",
      milestoneTitle: "Core Data Structures & Problem Solving",
    },
    {
      id: "sde_4",
      topic: "Caching & LRU",
      prompt: "How would you design an LRU cache with O(1) get and put operations?",
      hint: "Combine a hash map (key -> node) with a doubly linked list tracking most/least recent order.",
      beginnerExplanation: "A hash map gives fast lookup by key, and a doubly linked list lets you move a used item to the front and drop the oldest item at the back in O(1) time.",
      level: "Intermediate",
      milestoneId: "sde_y3_sys",
      milestoneTitle: "Backend Caching, Queues & Idempotency",
    },
    {
      id: "sde_5",
      topic: "Concurrency & Race Conditions",
      prompt: "Describe a race condition you could hit in a counter or booking service and how you'd prevent it cleanly.",
      hint: "Talk about atomic DB updates, transactions, optimistic locking, or mutexes.",
      beginnerExplanation: "A race condition happens when two requests read and update the same value at the same time, overwriting each other. Atomic updates or database transactions keep the final state accurate.",
      level: "Advanced",
      milestoneId: "sde_y3_sys",
      milestoneTitle: "Backend Caching, Queues & Idempotency",
    },
  ],
  "Backend Engineering": [
    {
      id: "be_1",
      topic: "REST API Design",
      prompt: "What makes a REST API well-designed, and when would you return HTTP 400 vs 401 vs 403 vs 409?",
      hint: "Map each status code to bad input, unauthenticated, forbidden permissions, and state conflict.",
      beginnerExplanation: "400 = bad request input, 401 = not logged in, 403 = logged in but not allowed, 409 = conflicts with existing state (like duplicate email).",
      level: "Beginner",
      milestoneId: "sde_y2_web",
      milestoneTitle: "Full-Stack TypeScript & REST APIs",
    },
    {
      id: "be_2",
      topic: "Webhook Idempotency",
      prompt: "A payment gateway sends the same webhook 3 times due to a timeout. How do you guarantee you credit the user only once?",
      hint: "Use a unique idempotency/event key constraint in PostgreSQL inside a transaction.",
      beginnerExplanation: "Save each incoming webhook ID with a UNIQUE database constraint. When duplicates arrive, the database rejects a second insert so the balance is updated only once.",
      level: "Intermediate",
      milestoneId: "sde_y3_sys",
      milestoneTitle: "Backend Caching, Queues & Idempotency",
    },
    {
      id: "be_3",
      topic: "SQL Indexing",
      prompt: "A PostgreSQL query slowed from 20ms to 4 seconds as the table grew. Walk me through how you debug and fix it.",
      hint: "Mention EXPLAIN ANALYZE, sequential scans, composite indexes, and N+1 queries.",
      beginnerExplanation: "Run `EXPLAIN ANALYZE` to check if Postgres is scanning every row (Seq Scan). Adding the right index on filtered/sorted columns usually speeds it up drastically.",
      level: "Intermediate",
      milestoneId: "sde_y2_db",
      milestoneTitle: "Relational SQL & PostgreSQL Performance",
    },
    {
      id: "be_4",
      topic: "Rate Limiting & Queues",
      prompt: "How would you handle a sudden 10x traffic spike on an API endpoint without knocking over your database?",
      hint: "Talk about Redis rate limiting, caching, async job queues, timeouts, and backpressure.",
      beginnerExplanation: "Protect the DB with a fast cache, queue slow tasks in the background instead of blocking requests, and add rate limiting so no single client overwhelms the server.",
      level: "Advanced",
      milestoneId: "sde_y3_sys",
      milestoneTitle: "Backend Caching, Queues & Idempotency",
    },
    {
      id: "be_5",
      topic: "Authentication & Sessions",
      prompt: "Compare HTTP-only signed cookies vs storing JWTs in localStorage. Which is safer against XSS?",
      hint: "Explain JavaScript access to localStorage, SameSite CSRF protection, and expiration.",
      beginnerExplanation: "HTTP-only cookies cannot be read by JavaScript, so an XSS script can't steal them. Pairing them with `SameSite=Lax` and `Secure` protects against most common session attacks.",
      level: "Intermediate",
      milestoneId: "sec_y2_owasp",
      milestoneTitle: "OWASP Top 10 & Safe Lab Exploitation",
    },
  ],
  "Frontend & Web": [
    {
      id: "fe_1",
      topic: "React Rendering",
      prompt: "Why does unnecessary re-rendering happen in React, and how do you investigate before prematurely adding useMemo?",
      hint: "Talk about state placement, stable keys, React DevTools Profiler, and moving state down.",
      beginnerExplanation: "A component re-renders whenever its state, parent, or context changes. Measure with React DevTools first; keeping state close to where it's used fixes most slow renders simply.",
      level: "Beginner",
      milestoneId: "sde_y2_web",
      milestoneTitle: "Full-Stack TypeScript & REST APIs",
    },
    {
      id: "fe_2",
      topic: "Offline-First PWAs",
      prompt: "How would you design a web app so users can bookmark items offline and sync cleanly when internet returns?",
      hint: "Service worker caching, IndexedDB (Dexie), FIFO sync queue, and idempotency keys.",
      beginnerExplanation: "Cache pages with a Service Worker, save local edits into IndexedDB right away, and put each edit in a queue that replays in order once the browser comes back online.",
      level: "Intermediate",
      milestoneId: "sde_y2_web",
      milestoneTitle: "Full-Stack TypeScript & REST APIs",
    },
    {
      id: "fe_3",
      topic: "Web Performance",
      prompt: "Your landing page feels slow on 4G Android phones. What are the top 3 fixes you'd check first?",
      hint: "Image sizing/lazy loading, JS bundle size/code splitting, caching headers, and Core Web Vitals (LCP/INP).",
      beginnerExplanation: "Slow mobile loads usually come from huge uncompressed images, too much JavaScript downloaded up front, or render-blocking fonts/scripts.",
      level: "Beginner",
      milestoneId: "sde_y2_web",
      milestoneTitle: "Full-Stack TypeScript & REST APIs",
    },
    {
      id: "fe_4",
      topic: "Accessibility",
      prompt: "How do you make a modal dialog or dropdown accessible for keyboard and screen-reader users?",
      hint: "Semantic roles, Escape key close, focus management, aria-labels, and contrast.",
      beginnerExplanation: "Use proper `<button>` elements, label icon buttons with `aria-label`, let users close modals with Escape, and ensure focus moves inside and returns cleanly.",
      level: "Intermediate",
      milestoneId: "sde_y2_web",
      milestoneTitle: "Full-Stack TypeScript & REST APIs",
    },
  ],
  Cybersecurity: [
    {
      id: "sec_1",
      topic: "SQL Injection",
      prompt: "Explain how SQL injection works and the cleanest way to prevent it in backend code.",
      hint: "String concatenation vs parameterized queries / prepared statements.",
      beginnerExplanation: "SQL injection happens when user input is pasted straight into a SQL query, letting attackers change its command. Parameterized queries keep data separate from SQL code.",
      level: "Beginner",
      milestoneId: "sec_y2_owasp",
      milestoneTitle: "OWASP Top 10 & Safe Lab Exploitation",
    },
    {
      id: "sec_2",
      topic: "SSRF",
      prompt: "A feature lets users paste a URL to fetch a preview image. What security risk does that create and how do you mitigate it?",
      hint: "Mention SSRF targeting localhost/169.254.169.254, DNS rebinding, and strict allowlists/egress blocking.",
      beginnerExplanation: "SSRF tricks your server into fetching internal addresses (like cloud metadata endpoints). Block private IP ranges, validate schemes (https only), and restrict outbound network access.",
      level: "Intermediate",
      milestoneId: "sec_y2_owasp",
      milestoneTitle: "OWASP Top 10 & Safe Lab Exploitation",
    },
    {
      id: "sec_3",
      topic: "HMAC Webhooks",
      prompt: "How do you verify a GitHub or payment webhook really came from the provider and wasn't tampered with?",
      hint: "HMAC-SHA256 using a shared secret, raw body bytes, and constant-time comparison (`timingSafeEqual`).",
      beginnerExplanation: "The sender signs the payload with a secret key. Your server recomputes the signature and compares it in constant time so attackers can't forge or alter requests.",
      level: "Intermediate",
      milestoneId: "sec_y3_tm",
      milestoneTitle: "Threat Modeling & CI/CD Secret Scanning",
    },
    {
      id: "sec_4",
      topic: "TLS & HTTPS",
      prompt: "Walk me through what happens during an HTTPS connection setup at a high level.",
      hint: "DNS lookup, TCP handshake, TLS certificate validation, and symmetric session key negotiation.",
      beginnerExplanation: "HTTPS checks the server's certificate to prove its identity, then safely agrees on a fast encryption key so nobody on Wi-Fi can read or alter traffic.",
      level: "Beginner",
      milestoneId: "sec_y1_net",
      milestoneTitle: "Linux Hardening & HTTP/TLS Internals",
    },
  ],
  "Cloud & DevOps": [
    {
      id: "cld_1",
      topic: "Docker Layers",
      prompt: "Why does Dockerfile instruction order matter for build speed, and what is a multi-stage build?",
      hint: "Put `package.json` install before copying app source; keep final image free of build toolchains.",
      beginnerExplanation: "Docker caches each step. Copying `package.json` and installing first means changing one source file won't reinstall all dependencies. Multi-stage builds keep the final container small and secure.",
      level: "Beginner",
      milestoneId: "cld_y2_docker",
      milestoneTitle: "Docker, Compose & CI/CD Pipelines",
    },
    {
      id: "cld_2",
      topic: "Zero-Downtime Deploys",
      prompt: "How do you deploy a new backend version in Kubernetes or cloud without dropping active user requests?",
      hint: "Rolling updates, readiness probes, graceful SIGTERM shutdown, and backward-compatible DB migrations.",
      beginnerExplanation: "Start new pods, wait until health checks (readiness probes) pass before routing traffic, and let old pods finish active requests before shutting down.",
      level: "Intermediate",
      milestoneId: "cld_y3_iac",
      milestoneTitle: "Terraform IaC & Kubernetes Basics",
    },
    {
      id: "cld_3",
      topic: "Observability",
      prompt: "What is the difference between logs, metrics, and traces when debugging a slow production route?",
      hint: "Aggregate trends (metrics), single-request flow (traces), and detailed event context (logs).",
      beginnerExplanation: "Metrics tell you something is slow (e.g., p99 jumped), traces show which step took the time (DB vs external API), and logs explain the exact error message.",
      level: "Intermediate",
      milestoneId: "cld_y4_obs",
      milestoneTitle: "Observability, SLOs & Chaos Drills",
    },
    {
      id: "cld_4",
      topic: "CI/CD Pipelines",
      prompt: "What checks should run automatically on every pull request before merging to main?",
      hint: "Lint, typecheck, unit/integration tests, secret scanning, and preview build.",
      beginnerExplanation: "Automated PR checks catch syntax bugs, broken types, failing tests, and leaked secrets before bad code reaches production.",
      level: "Beginner",
      milestoneId: "cld_y2_docker",
      milestoneTitle: "Docker, Compose & CI/CD Pipelines",
    },
  ],
  "Product & Analytics": [
    {
      id: "prd_1",
      topic: "Funnel Analysis",
      prompt: "60% of new users drop off during onboarding. How would you investigate and prioritize one experiment?",
      hint: "Break down by step/device/source, talk to users, form a hypothesis, and pick one guardrail metric.",
      beginnerExplanation: "Find the exact screen where most users leave, compare mobile vs desktop, ask why they stopped, and run one small testable change to measure improvement.",
      level: "Beginner",
      milestoneId: "prd_y2_sql",
      milestoneTitle: "Funnel SQL & Cohort Retention",
    },
    {
      id: "prd_2",
      topic: "A/B Testing Guardrails",
      prompt: "An onboarding tweak increased signup rate by 12%. Why should you still check guardrail metrics before shipping?",
      hint: "Look at D7 retention, error rates, latency, and support tickets — quantity vs quality.",
      beginnerExplanation: "A change can boost clicks while hurting quality (e.g., users sign up faster but leave immediately after). Guardrail metrics make sure you didn't break retention or reliability.",
      level: "Intermediate",
      milestoneId: "prd_y3_exp",
      milestoneTitle: "A/B Testing & PRD Execution",
    },
    {
      id: "prd_3",
      topic: "Cohort Retention",
      prompt: "Why is D7/D30 cohort retention more informative than total registered users?",
      hint: "Total signups only go up; retention shows whether users actually keep coming back for value.",
      beginnerExplanation: "Total signups hide churn. Tracking the % of users who return 7 or 30 days later tells you if your product truly solves a problem.",
      level: "Beginner",
      milestoneId: "prd_y2_sql",
      milestoneTitle: "Funnel SQL & Cohort Retention",
    },
    {
      id: "prd_4",
      topic: "Prioritization",
      prompt: "You have engineering bandwidth for only 2 of 6 feature requests. How do you decide what ships first?",
      hint: "Impact vs effort (RICE/ICE), user evidence, strategic alignment, and reversibility.",
      beginnerExplanation: "Rank ideas by how many users they help, how big the impact is, how confident you are, and how much engineering time they need.",
      level: "Intermediate",
      milestoneId: "prd_y4_case",
      milestoneTitle: "APM Case Studies & Stakeholder Reviews",
    },
  ],
};

/**
 * Picks a randomized, varied set of questions for the given domain so each session feels fresh.
 */
export function buildDomainSession(domain: InterviewDomain, count = 4): {
  schema: ParsedJDSchema;
  questions: DomainQuestion[];
} {
  const pool = [...DOMAIN_QUESTION_BANK[domain]];
  // Fisher-Yates shuffle using Math.random() for genuine per-session variety
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const selected = pool.slice(0, Math.min(count, pool.length));
  const reqs = selected.map((q, idx) => ({
    id: `REQ-${idx + 1}`,
    category: "skill" as const,
    label: q.topic,
    importance: "core" as const,
  }));

  const schema: ParsedJDSchema = {
    role: `${domain} Practice Interview`,
    company: "Mock Loop",
    required_skills: selected.map((q) => q.topic),
    tools: [],
    responsibilities: selected.map((q) => q.prompt),
    requirements: reqs,
    groundingHash: `DOM-${domain.replace(/[^A-Z]/gi, "").slice(0, 4).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    sourceLabel: `Domain Mode • ${domain}`,
  };

  return { schema, questions: selected };
}
