import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Strictly enforces exclusion of medical/healthcare roles across the jobs board and APIs.
 */
const EXCLUDED_DOMAIN_TERMS = [
  "medical",
  "healthcare",
  "hospital",
  "pharma",
  "clinical",
  "mbbs",
  "nursing",
  "biotech",
  "dental",
  "patient care",
];

export function isNonMedicalEngineeringListing(input: {
  company?: string;
  role?: string;
  description?: string;
  track?: string;
}): boolean {
  const haystack = [input.company, input.role, input.description, input.track]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return !EXCLUDED_DOMAIN_TERMS.some((term) => haystack.includes(term));
}

export function daysUntil(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return null;
  const now = Date.now();
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}

export function formatDeadlineLabel(isoDate: string | null | undefined, fallback?: string): string {
  if (!isoDate) return fallback || "Check official portal";
  const d = daysUntil(isoDate);
  if (d === null) return fallback || "Check official portal";
  if (d < 0) return "Closed";
  if (d === 0) return "Closes today";
  if (d === 1) return "1 day left";
  if (d <= 7) return `${d} days left`;
  return new Date(isoDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatVerifiedDate(isoDate?: string): string {
  if (!isoDate) return "Not yet verified";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "Not yet verified";
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatInr(amount: number | null): string {
  if (amount === null) return "Unpaid / Equity";
  if (amount === 0) return "Free";
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `0x${(h >>> 0).toString(16).padStart(8, "0")}`;
}

export function computeReadinessScore(
  completedMilestoneIds: string[],
  requiredSkills: string[],
  allMilestoneSkillsById: Record<string, string[]>,
  mergedPrCount: number
): { score: number; matched: string[]; missing: string[] } {
  const acquired = new Set<string>();
  for (const id of completedMilestoneIds) {
    for (const s of allMilestoneSkillsById[id] ?? []) {
      acquired.add(s.toLowerCase());
    }
  }
  const matched: string[] = [];
  const missing: string[] = [];
  for (const skill of requiredSkills) {
    const key = skill.toLowerCase();
    const hasSkill =
      acquired.has(key) ||
      Array.from(acquired).some((a) => a.includes(key) || key.includes(a));
    if (hasSkill) matched.push(skill);
    else missing.push(skill);
  }
  const skillRatio = requiredSkills.length
    ? matched.length / requiredSkills.length
    : 0.6;
  const prBonus = Math.min(20, mergedPrCount * 4);
  const score = Math.min(100, Math.round(skillRatio * 80 + prBonus));
  return { score, matched, missing };
}

export function buildColdDmTemplate(params: {
  channel: "linkedin" | "email" | "x";
  company: string;
  role: string;
  studentName: string;
  college: string;
  year: number;
  topPrRepo: string;
  portfolioUrl: string;
  recipientName?: string;
}): string {
  const target = params.recipientName?.trim() || "Hiring Team / Eng Lead";
  if (params.channel === "x") {
    return `Hi ${target} — saw ${params.company}'s ${params.role} opening. I'm ${params.studentName} (Yr ${params.year}, ${params.college}). Recently shipped merged PRs to ${params.topPrRepo}. Proof-of-work portfolio: ${params.portfolioUrl}. Would love 2 mins for a referral/feedback!`;
  }
  if (params.channel === "email") {
    return `Subject: ${params.role} Application — ${params.studentName} (Proof-of-Work + Merged PRs)

Hi ${target},

I'm ${params.studentName}, a Year ${params.year} engineering student at ${params.college}, applying for the ${params.role} role at ${params.company}.

Instead of just listing coursework, here's my verifiable proof-of-work:
- Merged open-source PRs (including ${params.topPrRepo})
- Public portfolio with rubric-verified reviews & milestones: ${params.portfolioUrl}

If my background aligns with what your team needs, would you be open to referring me or sharing a quick note with the hiring manager?

Best regards,
${params.studentName}`;
  }
  return `Hi ${target},

Hope you're doing well! I noticed the ${params.role} internship opening at ${params.company} and would love to be considered.

I'm a Year ${params.year} student from ${params.college} building proof-of-work publicly — recently had PRs merged in ${params.topPrRepo}. You can verify my shipped projects, hackathon builds, and roadmap milestones here: ${params.portfolioUrl}

If you have a minute, would you be open to sharing a referral? Happy to tailor a quick summary. Thanks!`;
}

let eventCounter = 0;

export function makeEventId(prefix: string): string {
  eventCounter += 1;
  return `${prefix}_${Date.now()}_${eventCounter}`;
}

export function nowMs(): number {
  return Date.now();
}
