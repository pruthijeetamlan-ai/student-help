import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerStore } from "@/lib/store";
import type { RoadmapMilestone, RoadmapTrack } from "@/lib/types";

const GenerateSchema = z.object({
  goal: z.string().min(3).max(200),
});

interface DomainBlueprint {
  keywords: string[];
  label: string;
  milestones: Array<{
    year: number;
    title: string;
    description: string;
    skills: string[];
    powBenchmark: string;
    estimatedHours: number;
  }>;
}

const DOMAIN_BLUEPRINTS: DomainBlueprint[] = [
  {
    keywords: ["ai", "ml", "machine learning", "deep learning", "llm", "rag", "data science", "nlp"],
    label: "AI / ML Engineering",
    milestones: [
      {
        year: 1,
        title: "Python, Linear Algebra & Data Foundations",
        description: "Build fluency in Python, NumPy, Pandas, probability, and reproducible notebooks.",
        skills: ["Python", "Statistics", "NumPy", "Git"],
        powBenchmark: "Publish 2 clean EDA notebooks with visual takeaways on GitHub",
        estimatedHours: 32,
      },
      {
        year: 2,
        title: "Classical ML, Validation & Feature Pipelines",
        description: "Train scikit-learn baselines, avoid data leakage, and evaluate precision/recall cleanly.",
        skills: ["Machine Learning", "SQL", "Cross-Validation"],
        powBenchmark: "Ship 1 end-to-end prediction API comparing 3 models with error analysis",
        estimatedHours: 45,
      },
      {
        year: 3,
        title: "Deep Learning, PyTorch & Grounded RAG Systems",
        description: "Implement neural nets, embeddings, pgvector hybrid search, and citation evaluation.",
        skills: ["PyTorch", "Vector Search", "RAG", "Prompt Evaluation"],
        powBenchmark: "Deploy a cited document Q&A tool with an automated hallucination eval script",
        estimatedHours: 55,
      },
      {
        year: 4,
        title: "Inference Optimization, MLOps & Research PRs",
        description: "Quantization, latency profiling, Docker serving, and open-source AI contributions.",
        skills: ["FastAPI", "Docker", "Observability", "Open Source"],
        powBenchmark: "Merge 2 PRs in an AI/ML repo and publish a p99 latency benchmark",
        estimatedHours: 40,
      },
    ],
  },
  {
    keywords: ["gsoc", "open source", "oss", "rust", "go", "linux", "kernel", "compiler"],
    label: "Open-Source & Systems (GSoC)",
    milestones: [
      {
        year: 1,
        title: "Git Internals, Linux CLI & Issue Triage",
        description: "Read unfamiliar codebases, write clean commit messages, and reproduce bugs locally.",
        skills: ["Git", "Linux", "Debugging", "Testing"],
        powBenchmark: "Submit 3 clean documentation or bug-repro PRs to active OSS repos",
        estimatedHours: 24,
      },
      {
        year: 2,
        title: "Memory, Concurrency & Core Language Mastery",
        description: "Build deep systems intuition in your target org's primary language (Rust/Go/C++/Python).",
        skills: ["Systems Programming", "Concurrency", "Unit Testing"],
        powBenchmark: "Publish a CLI tool with automated CI tests and benchmarks",
        estimatedHours: 48,
      },
      {
        year: 3,
        title: "Consistent Merged PRs & GSoC Proposal Craft",
        description: "Pick 2 past GSoC orgs, collaborate with maintainers, and draft a scoped milestone plan.",
        skills: ["Open Source", "Code Review", "Technical Writing"],
        powBenchmark: "Get 4+ PRs merged and have 1 mentor review your GSoC proposal draft",
        estimatedHours: 55,
      },
      {
        year: 4,
        title: "Maintainer Mindset & Architecture RFCs",
        description: "Review peer PRs, profile performance regressions, and author design docs.",
        skills: ["System Design", "Profiling", "Communication"],
        powBenchmark: "Complete a multi-week OSS feature RFC from issue to release",
        estimatedHours: 38,
      },
    ],
  },
  {
    keywords: ["security", "cyber", "ctf", "bug bounty", "pentest", "appsec", "owasp", "hacking"],
    label: "Security & AppSec",
    milestones: [
      {
        year: 1,
        title: "Networking, HTTP/TLS & Linux Permissions",
        description: "Understand packets, DNS, TLS handshakes, and Unix privilege boundaries.",
        skills: ["Networking", "HTTP/TLS", "Linux"],
        powBenchmark: "Publish a packet-level walkthrough of an HTTPS request lifecycle",
        estimatedHours: 28,
      },
      {
        year: 2,
        title: "OWASP Top 10 & Authorized Lab Practice",
        description: "Master XSS, SQLi, SSRF, IDOR, CSRF, and secure remediation patches.",
        skills: ["OWASP Top 10", "Burp Suite", "OAuth 2.0"],
        powBenchmark: "Write 5 ethical CTF/lab write-ups with exact code fixes",
        estimatedHours: 46,
      },
      {
        year: 3,
        title: "Threat Modeling, SAST & Cloud Security",
        description: "Run STRIDE reviews, Semgrep rules, secret scanning, and IAM least-privilege audits.",
        skills: ["Threat Modeling", "SAST", "GitHub Actions", "Cloud Security"],
        powBenchmark: "Add automated security checks to an open-source repo via PR",
        estimatedHours: 40,
      },
      {
        year: 4,
        title: "Incident Response & Security Systems",
        description: "WAF rules, rate limiting, anomaly detection, and crisp security postmortems.",
        skills: ["WAF", "Observability", "Communication"],
        powBenchmark: "Run a documented security audit for a real student or OSS project",
        estimatedHours: 35,
      },
    ],
  },
  {
    keywords: ["frontend", "ui", "ux", "react", "next", "web", "mobile", "flutter", "android", "ios"],
    label: "Product Frontend & Mobile",
    milestones: [
      {
        year: 1,
        title: "Semantic HTML, Modern CSS & JavaScript",
        description: "Responsive layouts, accessibility basics, DOM events, and async fetch hygiene.",
        skills: ["HTML/CSS", "JavaScript", "Accessibility", "Git"],
        powBenchmark: "Ship 2 mobile-first responsive apps scoring 95+ on Lighthouse",
        estimatedHours: 26,
      },
      {
        year: 2,
        title: "TypeScript, Component Architecture & State",
        description: "Reusable design systems, validation, URL/server state, and API error handling.",
        skills: ["TypeScript", "React", "Next.js", "Tailwind CSS"],
        powBenchmark: "Build and deploy a live utility used by 30+ classmates",
        estimatedHours: 42,
      },
      {
        year: 3,
        title: "Offline-First PWAs, Performance & Testing",
        description: "Service workers, IndexedDB caching, bundle profiling, and Playwright E2E checks.",
        skills: ["PWA", "IndexedDB", "Web Vitals", "Testing"],
        powBenchmark: "Ship an offline-capable app with automated E2E tests in CI",
        estimatedHours: 40,
      },
      {
        year: 4,
        title: "Design Engineering & Open-Source UI Contributions",
        description: "Micro-interactions, keyboard navigation, and upstream PRs in UI ecosystems.",
        skills: ["Design Systems", "A11y", "Open Source"],
        powBenchmark: "Merge 2 UI/accessibility PRs and pass 2 frontend mock loops",
        estimatedHours: 34,
      },
    ],
  },
  {
    keywords: ["cloud", "devops", "sre", "kubernetes", "docker", "aws", "terraform", "infra"],
    label: "Cloud, DevOps & SRE",
    milestones: [
      {
        year: 1,
        title: "Linux Admin, Networking & Shell Automation",
        description: "Processes, systemd, SSH, DNS, TCP/IP, and bash scripting fundamentals.",
        skills: ["Linux", "Networking", "Bash", "Git"],
        powBenchmark: "Automate server bootstrap and health checks in a public repo",
        estimatedHours: 26,
      },
      {
        year: 2,
        title: "Docker, Compose & CI/CD Pipelines",
        description: "Multi-stage Docker builds, layer caching, secrets management, and GitHub Actions.",
        skills: ["Docker", "CI/CD", "GitHub Actions"],
        powBenchmark: "Containerize a full-stack app cutting image size by 40%+",
        estimatedHours: 34,
      },
      {
        year: 3,
        title: "Terraform IaC & Kubernetes Orchestration",
        description: "Declarative cloud provisioning, deployments, readiness probes, and rollbacks.",
        skills: ["Terraform", "Kubernetes", "AWS"],
        powBenchmark: "Deploy a multi-service app with repeatable IaC and zero-downtime rollout",
        estimatedHours: 48,
      },
      {
        year: 4,
        title: "Observability, SLOs & Incident Playbooks",
        description: "Structured logs, OpenTelemetry traces, Prometheus/Grafana alerts, and chaos drills.",
        skills: ["Prometheus", "Grafana", "OpenTelemetry", "System Design"],
        powBenchmark: "Publish a latency SLO dashboard and load-test postmortem",
        estimatedHours: 36,
      },
    ],
  },
];

function buildGoalRoadmap(goal: string): RoadmapTrack {
  const lower = goal.toLowerCase();
  const matched = DOMAIN_BLUEPRINTS.find((bp) =>
    bp.keywords.some((kw) => lower.includes(kw))
  );

  const stamp = Date.now();
  const cleanGoal = goal.trim();

  if (matched) {
    return {
      slug: "CUSTOM",
      title: `Custom Roadmap: ${cleanGoal}`,
      description: `AI-structured 4-year proof-of-work roadmap tailored to "${cleanGoal}" (${matched.label} foundations).`,
      generatedForGoal: cleanGoal,
      generatedAt: new Date().toISOString(),
      milestones: matched.milestones.map((m, idx): RoadmapMilestone => ({
        id: `custom_${stamp}_${idx}`,
        trackSlug: "CUSTOM",
        year: m.year,
        title: idx === 0 ? `${m.title}` : m.title,
        description: `${m.description} Directly aligned with: ${cleanGoal}.`,
        skills: m.skills,
        powBenchmark: m.powBenchmark,
        estimatedHours: m.estimatedHours,
      })),
    };
  }

  // Extract meaningful words from any arbitrary goal (e.g. "Quant finance", "Game dev", "Robotics")
  const tokens = cleanGoal
    .replace(/[^a-zA-Z0-9+#/.\s-]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["and", "the", "for", "with", "become", "crack", "learn", "get", "into", "want", "how"].includes(w.toLowerCase()));
  const topicLabel = tokens.slice(0, 3).join(" ") || cleanGoal.slice(0, 32);

  return {
    slug: "CUSTOM",
    title: `Custom Roadmap: ${cleanGoal}`,
    description: `Structured Year 1–4 execution plan generated for "${cleanGoal}" with verifiable proof-of-work milestones.`,
    generatedForGoal: cleanGoal,
    generatedAt: new Date().toISOString(),
    milestones: [
      {
        id: `custom_${stamp}_0`,
        trackSlug: "CUSTOM",
        year: 1,
        title: `${topicLabel} Core Fundamentals & Tooling`,
        description: `Build strong fundamentals, set up your local dev workflow, and document key mental models for ${cleanGoal}.`,
        skills: [topicLabel, "Git", "Documentation"],
        powBenchmark: `Publish a public starter repo + learning log covering ${topicLabel} basics`,
        estimatedHours: 28,
      },
      {
        id: `custom_${stamp}_1`,
        trackSlug: "CUSTOM",
        year: 2,
        title: `Hands-On Applied Projects in ${topicLabel}`,
        description: `Move past tutorials by building realistic end-to-end projects solving concrete problems related to ${cleanGoal}.`,
        skills: [topicLabel, "APIs / Architecture", "Testing"],
        powBenchmark: `Ship 2 deployed or runnable ${topicLabel} projects with clear READMEs & demos`,
        estimatedHours: 46,
      },
      {
        id: `custom_${stamp}_2`,
        trackSlug: "CUSTOM",
        year: 3,
        title: `Open-Source, Hackathons & Peer Audits`,
        description: `Validate your skills publicly with community contributions, hackathons, and rubric-based feedback.`,
        skills: ["Open Source", "Code Review", "Hackathons", topicLabel],
        powBenchmark: `Land 2+ merged PRs or hackathon submissions aligned with ${topicLabel}`,
        estimatedHours: 50,
      },
      {
        id: `custom_${stamp}_3`,
        trackSlug: "CUSTOM",
        year: 4,
        title: `Production Case Study & Interview Readiness`,
        description: `Combine benchmarks, architecture trade-offs, and mock interviews to convert off-campus applications.`,
        skills: ["System Design", "Benchmarking", "Communication"],
        powBenchmark: `Complete 3 mock interviews (80%+) and attach a capstone case study to your portfolio`,
        estimatedHours: 36,
      },
    ],
  };
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = GenerateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a goal (at least 3 characters)." },
        { status: 400 }
      );
    }

    const goal = parsed.data.goal.trim();

    // Optional live OpenAI generation if configured in env
    if (process.env.OPENAI_API_KEY) {
      try {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            temperature: 0.4,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content:
                  'Generate a practical 4-year engineering career roadmap in JSON with shape: { "title": string, "description": string, "milestones": [ { "year": 1|2|3|4, "title": string, "description": string, "skills": string[], "powBenchmark": string, "estimatedHours": number } ] } with 4 to 6 concrete milestones.',
              },
              { role: "user", content: `Goal: ${goal}` },
            ],
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const content = data.choices?.[0]?.message?.content;
          if (content) {
            const json = JSON.parse(content) as {
              title?: string;
              description?: string;
              milestones?: Array<{
                year: number;
                title: string;
                description: string;
                skills: string[];
                powBenchmark: string;
                estimatedHours: number;
              }>;
            };
            if (json.milestones?.length) {
              const stamp = Date.now();
              const track: RoadmapTrack = {
                slug: "CUSTOM",
                title: json.title || `Custom Roadmap: ${goal}`,
                description: json.description || `Tailored roadmap for ${goal}`,
                generatedForGoal: goal,
                generatedAt: new Date().toISOString(),
                milestones: json.milestones.map((m, idx) => ({
                  id: `custom_ai_${stamp}_${idx}`,
                  trackSlug: "CUSTOM",
                  year: Math.min(4, Math.max(1, Math.round(m.year || idx + 1))),
                  title: m.title,
                  description: m.description,
                  skills: Array.isArray(m.skills) ? m.skills.slice(0, 5) : [goal],
                  powBenchmark: m.powBenchmark,
                  estimatedHours: Math.max(6, Math.min(120, Math.round(m.estimatedHours || 24))),
                })),
              };
              const store = getServerStore();
              store.customRoadmap = track;
              return NextResponse.json({ track, generator: "openai" });
            }
          }
        }
      } catch {
        // Fall through cleanly to deterministic goal generator
      }
    }

    const track = buildGoalRoadmap(goal);
    const store = getServerStore();
    store.customRoadmap = track;
    return NextResponse.json({ track, generator: "proofgrid-planner" });
  } catch {
    return NextResponse.json({ error: "Could not generate roadmap right now." }, { status: 500 });
  }
}
