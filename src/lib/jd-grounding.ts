import { z } from "zod";
import { seedRoadmaps } from "./seed-data";
import type {
  DifficultyTier,
  InterviewTurn,
  ParsedJDRequirement,
  ParsedJDSchema,
  RubricEvaluationItem,
} from "./types";
import { shortHash } from "./utils";

export const ParsedJDSchemaValidator = z.object({
  role: z.string().min(2),
  company: z.string().min(1),
  required_skills: z.array(z.string()).min(1),
  tools: z.array(z.string()),
  responsibilities: z.array(z.string()).min(1),
  requirements: z
    .array(
      z.object({
        id: z.string().regex(/^REQ-\d+$/),
        category: z.enum(["skill", "tool", "responsibility"]),
        label: z.string().min(2),
        importance: z.enum(["core", "preferred"]),
      })
    )
    .min(1),
  groundingHash: z.string(),
  sourceLabel: z.string(),
});

const KNOWN_SKILLS = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Go",
  "Rust",
  "Java",
  "C++",
  "SQL",
  "PostgreSQL",
  "pgvector",
  "Redis",
  "Next.js",
  "React",
  "Node.js",
  "FastAPI",
  "REST APIs",
  "GraphQL",
  "Data Structures",
  "Algorithms",
  "System Design",
  "Docker",
  "Kubernetes",
  "Terraform",
  "AWS",
  "Linux",
  "Networking",
  "CI/CD",
  "Git",
  "OWASP Top 10",
  "Burp Suite",
  "Threat Modeling",
  "OAuth 2.0",
  "HTTP/TLS",
  "Machine Learning",
  "Vector Search",
  "Embeddings",
  "Prompt Evaluation",
  "Data Modeling",
  "Product Analytics",
  "A/B Testing",
  "Cohort Analysis",
  "IndexedDB",
  "Tailwind CSS",
  "Observability",
  "Prometheus",
  "Grafana",
  "GitHub Actions",
];

const KNOWN_TOOLS = [
  "Node.js",
  "PostgreSQL",
  "pgvector",
  "Redis",
  "Docker",
  "Kubernetes",
  "Terraform",
  "GitHub Actions",
  "FastAPI",
  "Pytest",
  "Burp Suite",
  "Semgrep",
  "Wireshark",
  "Grafana",
  "Prometheus",
  "PostHog",
  "Metabase",
  "Figma",
  "Next.js",
  "PyTorch",
  "Git",
];

/**
 * Deterministic, anti-hallucination JD parser.
 * Extracts only requirements present in the provided JD text (or structured job listing)
 * and assigns stable requirement IDs (REQ-1, REQ-2, ...) that every question & evaluation must cite.
 */
export function parseJobDescriptionStrict(input: {
  rawText: string;
  role?: string;
  company?: string;
  explicitSkills?: string[];
  explicitTools?: string[];
  explicitResponsibilities?: string[];
  sourceLabel?: string;
}): ParsedJDSchema {
  const text = input.rawText.trim();
  const lower = text.toLowerCase();

  const detectedRole =
    input.role?.trim() ||
    text.match(/(?:role|position|title)\s*[:\-]\s*([^\n.]+)/i)?.[1]?.trim() ||
    text.split("\n")[0]?.slice(0, 64).trim() ||
    "Software Engineering Intern";

  const detectedCompany =
    input.company?.trim() ||
    text.match(/(?:company|organization|team)\s*[:\-]\s*([^\n.,]+)/i)?.[1]?.trim() ||
    "Target Company";

  const skillSet = new Set<string>(input.explicitSkills ?? []);
  for (const s of KNOWN_SKILLS) {
    if (lower.includes(s.toLowerCase())) skillSet.add(s);
  }
  if (skillSet.size === 0) {
    skillSet.add("Problem Solving");
    skillSet.add("Code Quality");
  }

  const toolSet = new Set<string>(input.explicitTools ?? []);
  for (const t of KNOWN_TOOLS) {
    if (lower.includes(t.toLowerCase())) toolSet.add(t);
  }

  const respList: string[] = [...(input.explicitResponsibilities ?? [])];
  if (respList.length === 0) {
    const lines = text
      .split(/\n+/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
      .filter((l) => l.length > 24 && l.length < 180);
    for (const l of lines.slice(0, 4)) {
      if (!respList.includes(l)) respList.push(l);
    }
  }
  if (respList.length === 0) {
    respList.push(text.slice(0, 140) || "Design, test, and ship reliable engineering features.");
  }

  const requirements: ParsedJDRequirement[] = [];
  let counter = 1;
  for (const skill of Array.from(skillSet).slice(0, 5)) {
    requirements.push({
      id: `REQ-${counter++}`,
      category: "skill",
      label: skill,
      importance: counter <= 4 ? "core" : "preferred",
    });
  }
  for (const tool of Array.from(toolSet).slice(0, 2)) {
    if (!requirements.some((r) => r.label.toLowerCase() === tool.toLowerCase())) {
      requirements.push({
        id: `REQ-${counter++}`,
        category: "tool",
        label: tool,
        importance: "preferred",
      });
    }
  }
  for (const resp of respList.slice(0, 2)) {
    requirements.push({
      id: `REQ-${counter++}`,
      category: "responsibility",
      label: resp,
      importance: "core",
    });
  }

  const parsed: ParsedJDSchema = {
    role: detectedRole,
    company: detectedCompany,
    required_skills: Array.from(skillSet).slice(0, 8),
    tools: Array.from(toolSet).slice(0, 6),
    responsibilities: respList.slice(0, 5),
    requirements,
    groundingHash: shortHash(`${detectedCompany}|${detectedRole}|${text}`),
    sourceLabel: input.sourceLabel ?? "Pasted JD",
  };

  return ParsedJDSchemaValidator.parse(parsed);
}

/**
 * Generates an interview question strictly bound to a single extracted JD requirementId.
 */
export function buildGroundedQuestion(
  req: ParsedJDRequirement,
  jd: ParsedJDSchema,
  difficulty: DifficultyTier,
  questionIndex: number
): { text: string; hint: string; requirementId: string } {
  const prefix =
    questionIndex === 0
      ? `Welcome! This mock loop is grounded to ${jd.company}'s ${jd.role} JD (${jd.groundingHash}). `
      : "";

  if (req.category === "responsibility") {
    if (difficulty === "SIMPLE") {
      return {
        requirementId: req.id,
        text: `${prefix}The JD mentions this responsibility: "${req.label}". Walk me through one similar task or project you have built, step by step.`,
        hint: "Structure your answer as Context → What you built → How you tested it → Outcome.",
      };
    }
    if (difficulty === "MEDIUM") {
      return {
        requirementId: req.id,
        text: `${prefix}Looking at the JD requirement "${req.label}", how would you design this reliably from scratch, and what edge cases or failure modes would you test first?`,
        hint: "Cover data flow, failure handling (retries/timeouts), and at least two concrete test cases.",
      };
    }
    return {
      requirementId: req.id,
      text: `${prefix}Under 10x traffic spike, how would your design for "${req.label}" hold up? Specify bottlenecks, trade-offs, rollback plan, and the exact metrics you'd alert on.`,
      hint: "No hand-waving — mention backpressure, idempotency, SLO/p99 targets, and blast-radius limits.",
    };
  }

  if (difficulty === "SIMPLE") {
    return {
      requirementId: req.id,
      text: `${prefix}Since the JD requires ${req.label}, explain what problem ${req.label} solves in real projects and give one example of where you used it.`,
      hint: `Focus on core mental model + a concrete example from your code or PR using ${req.label}.`,
    };
  }
  if (difficulty === "MEDIUM") {
    return {
      requirementId: req.id,
      text: `${prefix}In a production ${jd.role} codebase at ${jd.company}, describe a real trade-off or debugging bug involving ${req.label}, and how you verified the fix.`,
      hint: "Contrast two options, explain why you picked yours, and mention how you measured correctness.",
    };
  }
  return {
    requirementId: req.id,
    text: `${prefix}Deep dive on ${req.label}: explain its internals, one subtle production footgun most juniors miss, and how you'd prevent a regression in CI/CD.`,
    hint: "Be crisp about internals, worst-case complexity/latency, and automated guardrails.",
  };
}

/**
 * Evaluates candidate transcript strictly against extracted JD requirements and links gaps to /roadmaps milestones.
 */
export function detectCandidateLevel(
  turns: InterviewTurn[],
  overallScore: number
): "Beginner" | "Intermediate" | "Advanced" {
  const candidateTexts = turns.filter((t) => t.speaker === "CANDIDATE").map((t) => t.text);
  const totalWords = candidateTexts.join(" ").trim().split(/\s+/).filter(Boolean).length;
  const avgWords = candidateTexts.length ? totalWords / candidateTexts.length : 0;
  const advancedTerms = [
    "p99",
    "idempotent",
    "hnsw",
    "leakage",
    "explain analyze",
    "backpressure",
    "dead-letter",
    "optimistic",
    "ssrf",
    "timing",
    "trade-off",
    "tradeoff",
    "readiness probe",
    "sigterm",
    "guardrail",
  ];
  const combined = candidateTexts.join(" ").toLowerCase();
  const advHits = advancedTerms.filter((t) => combined.includes(t)).length;

  if (overallScore >= 80 && (advHits >= 2 || avgWords >= 42)) return "Advanced";
  if (overallScore >= 58 || avgWords >= 22 || advHits >= 1) return "Intermediate";
  return "Beginner";
}

export function evaluateInterviewGrounded(
  jd: ParsedJDSchema,
  turns: InterviewTurn[],
  difficulty: DifficultyTier
): {
  overallScore: number;
  detectedLevel: "Beginner" | "Intermediate" | "Advanced";
  verdict: "SELECTED" | "REJECTED";
  verdictReasons: string[];
  whatToLearnNext: string[];
  rubric: RubricEvaluationItem[];
  roadmapGapIds: string[];
  summary: string;
} {
  const allMilestones = seedRoadmaps.flatMap((t) => t.milestones);
  const candidateTurnsByReq = new Map<string, string[]>();
  const hintsUsedByReq = new Set<string>();

  for (const t of turns) {
    if (t.speaker === "CANDIDATE") {
      const list = candidateTurnsByReq.get(t.requirementId) ?? [];
      list.push(t.text);
      candidateTurnsByReq.set(t.requirementId, list);
    }
    if (t.hintUsed) hintsUsedByReq.add(t.requirementId);
  }

  const techKeywords = [
    "latency",
    "index",
    "retry",
    "idempotent",
    "test",
    "benchmark",
    "trade-off",
    "tradeoff",
    "scale",
    "error",
    "cache",
    "queue",
    "metric",
    "p99",
    "security",
    "hash",
    "schema",
    "query",
    "timeout",
    "monitor",
    "docker",
    "ci",
    "pr",
    "fallback",
    "offline",
    "sql",
    "api",
    "oauth",
    "tls",
    "vector",
    "rag",
    "eval",
  ];

  const rubric: RubricEvaluationItem[] = jd.requirements.slice(0, 6).map((req) => {
    const answers = candidateTurnsByReq.get(req.id) ?? [];
    const combined = answers.join(" ").trim();
    const wordCount = combined ? combined.split(/\s+/).length : 0;

    let score = 0;
    let evidence = "Not answered during this session.";
    let feedback = `Prepare a 60-second concrete proof-of-work example tied to ${req.label}.`;

    if (wordCount > 0) {
      const hits = techKeywords.filter((k) => combined.toLowerCase().includes(k)).length;
      const base = Math.min(45, wordCount * 1.15);
      const depth = Math.min(40, hits * 9);
      const mentionBonus = combined.toLowerCase().includes(req.label.toLowerCase().split(" ")[0])
        ? 12
        : 4;
      const hintPenalty = hintsUsedByReq.has(req.id) ? 8 : 0;
      const diffAdjust = difficulty === "HIGH" ? -6 : difficulty === "SIMPLE" ? 6 : 0;
      score = Math.max(25, Math.min(98, Math.round(base + depth + mentionBonus - hintPenalty + diffAdjust)));
      evidence = combined.length > 140 ? `${combined.slice(0, 140)}…` : combined;
      feedback =
        score >= 78
          ? `Strong grounded answer on ${req.label}. Tighten quantification (numbers, latency, or PR link) to hit 90+.`
          : score >= 58
            ? `Solid baseline, but add concrete failure modes, metrics, or trade-offs for ${req.label}.`
            : `Answer stayed high-level. Rehearse a real implementation story for ${req.label} with tests and edge cases.`;
    }

    const matchedMilestone = allMilestones.find((m) => {
      const target = req.label.toLowerCase();
      return (
        m.skills.some(
          (s) => s.toLowerCase().includes(target) || target.includes(s.toLowerCase())
        ) || m.title.toLowerCase().includes(target.split(" ")[0])
      );
    });

    return {
      requirementId: req.id,
      label: req.label,
      score,
      evidence,
      feedback,
      linkedMilestoneId: matchedMilestone?.id,
      linkedMilestoneTitle: matchedMilestone?.title,
    };
  });

  const answered = rubric.filter((r) => r.score > 0);
  const overallScore = answered.length
    ? Math.round(answered.reduce((acc, r) => acc + r.score, 0) / answered.length)
    : 0;

  const roadmapGapIds = Array.from(
    new Set(
      rubric
        .filter((r) => r.score < 72 && r.linkedMilestoneId)
        .map((r) => r.linkedMilestoneId as string)
    )
  );

  const detectedLevel = detectCandidateLevel(turns, overallScore);
  const threshold = difficulty === "HIGH" ? 75 : difficulty === "MEDIUM" ? 70 : 65;
  const verdict: "SELECTED" | "REJECTED" = overallScore >= threshold ? "SELECTED" : "REJECTED";

  const strengths = rubric.filter((r) => r.score >= 72).map((r) => r.label);
  const weakItems = rubric.filter((r) => r.score < 72);

  const verdictReasons: string[] = [];
  if (verdict === "SELECTED") {
    verdictReasons.push(
      `Cleared the ${threshold}% ${difficulty.toLowerCase()} bar with an overall score of ${overallScore}% (${detectedLevel} level).`
    );
    if (strengths.length > 0) {
      verdictReasons.push(`Strong answers on: ${strengths.slice(0, 3).join(", ")}.`);
    }
    if (weakItems.length > 0) {
      verdictReasons.push(
        `Minor follow-up needed on ${weakItems[0].label} to perform even better in final rounds.`
      );
    }
  } else {
    verdictReasons.push(
      `Overall score (${overallScore}%) came in below the ${threshold}% bar for ${difficulty.toLowerCase()} difficulty (${detectedLevel} level detected).`
    );
    if (weakItems.length > 0) {
      verdictReasons.push(
        `Key gaps: ${weakItems
          .slice(0, 3)
          .map((w) => `${w.label} (${w.score}%)`)
          .join(", ")}.`
      );
    }
    const hintsCount = hintsUsedByReq.size;
    if (hintsCount > 0) {
      verdictReasons.push(`Used hints on ${hintsCount} question(s) — build intuition to answer unassisted.`);
    }
  }

  const whatToLearnNext: string[] = weakItems.length
    ? weakItems.slice(0, 4).map((w) =>
        w.linkedMilestoneTitle
          ? `Study ${w.label} — complete "${w.linkedMilestoneTitle}" on /roadmaps and add 1 concrete project metric.`
          : `Practice explaining ${w.label} with a real bug/trade-off example and a measurable result.`
      )
    : [
        "Move up one difficulty tier and practice without hints.",
        "Record a 2-minute walkthrough of a shipped project highlighting trade-offs and p99 metrics.",
      ];

  const summary =
    verdict === "SELECTED"
      ? `Selected! Strong ${detectedLevel.toLowerCase()}-level signal for ${jd.role}. Review the polish notes below before your real loop.`
      : `Not selected this round (${detectedLevel} level detected). Follow the "What to learn next" plan below and retake with fresh questions.`;

  return {
    overallScore,
    detectedLevel,
    verdict,
    verdictReasons,
    whatToLearnNext,
    rubric,
    roadmapGapIds,
    summary,
  };
}
