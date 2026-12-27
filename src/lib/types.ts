export type JobTrack = "SDE" | "AI_DATA" | "SECURITY" | "IT_CLOUD" | "GROWTH";
export type RoadmapTrackType = "SDE" | "AI_DATA" | "SECURITY" | "IT_CLOUD" | "PRODUCT";
export type ApplicationStage =
  | "SAVED"
  | "APPLIED"
  | "REFERRAL_REQUESTED"
  | "INTERVIEWING"
  | "OFFER"
  | "REJECTED";
export type DifficultyTier = "SIMPLE" | "MEDIUM" | "HIGH";
export type LanguageMode = "ENGLISH" | "HINGLISH";
export type ChatLanguage = "auto" | "en" | "hi-en";

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  name: string;
  college: string;
  academicYear: number;
  gradYear: number;
  targetTrack: RoadmapTrackType;
  githubUsername: string;
  reputationScore: number;
  bio: string;
  isPublicPortfolio: boolean;
  provider?: "google" | "github" | "guest";
  avatarUrl?: string;
}

export type CompanyTier = "FAANG" | "PRODUCT" | "OPEN_SOURCE" | "STARTUP";

export interface JobListing {
  id: string;
  company: string;
  role: string;
  track: JobTrack;
  location: string;
  remote: boolean;
  stipendMonthlyInr: number | null;
  eligibleYears: number[];
  eligibilityText?: string;
  requiredSkills: string[];
  preferredSkills: string[];
  responsibilities: string[];
  tools: string[];
  applyUrl: string;
  verifiedSource: string;
  deadline: string | null; // ISO date, or null if cycle not yet published (never invent dates!)
  deadlineNote?: string;
  lastVerifiedAt?: string; // ISO date of last official verification
  companyTier?: CompanyTier;
  programType?: "INTERNSHIP" | "FELLOWSHIP" | "GSOC";
  isActive: boolean;
  description: string;
}

export interface ApplicationRecord {
  id: string;
  jobId: string;
  stage: ApplicationStage;
  notes: string;
  referralName: string;
  coldDmSentAt: string | null;
  updatedAt: string;
}

export interface RoadmapMilestone {
  id: string;
  trackSlug: RoadmapTrackType | "CUSTOM";
  year: number;
  title: string;
  description: string;
  skills: string[];
  powBenchmark: string;
  estimatedHours: number;
  sourceBookId?: string;
}

export interface RoadmapTrack {
  slug: RoadmapTrackType | "CUSTOM";
  title: string;
  description: string;
  milestones: RoadmapMilestone[];
  generatedForGoal?: string;
  generatedAt?: string;
}

export interface OpenSourceRepo {
  id: string;
  fullName: string;
  description: string;
  language: string;
  track: JobTrack;
  stars: number;
  goodFirstIssues: number;
  gsocOrg: boolean;
  difficulty: "Beginner" | "Intermediate";
  repoUrl: string;
  topics: string[];
}

export interface PullRequestLog {
  id: string;
  repoFullName: string;
  prNumber: number;
  title: string;
  prUrl: string;
  mergedAt: string;
  additions: number;
  deletions: number;
  verifiedHash: string;
  source: "github_webhook" | "github_oauth" | "simulated_verify";
}

export interface Hackathon {
  id: string;
  name: string;
  organizer: string;
  mode: "Online" | "Hybrid" | "In-Person";
  prizePool: string;
  deadline: string;
  eventDate: string;
  themes: string[];
  registerUrl: string;
  isGSoCLike: boolean;
}

export interface TeamLobby {
  id: string;
  hackathonId: string;
  teamName: string;
  projectPitch: string;
  neededRoles: string[];
  maxSize: number;
  creatorName: string;
  members: Array<{ name: string; role: string }>;
}

export interface PeerReview {
  id: string;
  reviewerName: string;
  reviewerReputation: number;
  artifactType: "RESUME" | "PROJECT" | "GITHUB_REPO";
  artifactName: string;
  artifactUrl: string;
  rubricScores: {
    clarity: number;
    depth: number;
    impact: number;
    codeQuality: number;
  };
  overallScore: number;
  summary: string;
  badgeAwarded: string;
  createdAt: string;
}

export interface Mentor {
  id: string;
  name: string;
  company: string;
  role: string;
  almaMater: string;
  track: JobTrack;
  sessionMinutes: number;
  priceInr: number;
  rating: number;
  sessionsDone: number;
  slots: string[];
  bio: string;
}

export interface MentorBooking {
  id: string;
  mentorId: string;
  mentorName: string;
  company: string;
  slotLabel: string;
  topic: string;
  status: "CONFIRMED";
  createdAt: string;
}

export interface MentorEndorsement {
  id: string;
  mentorName: string;
  company: string;
  quote: string;
  skillTag: string;
  createdAt: string;
}

export interface ParsedJDRequirement {
  id: string; // e.g., "REQ-1"
  category: "skill" | "tool" | "responsibility";
  label: string;
  importance: "core" | "preferred";
}

export interface ParsedJDSchema {
  role: string;
  company: string;
  required_skills: string[];
  tools: string[];
  responsibilities: string[];
  requirements: ParsedJDRequirement[];
  groundingHash: string;
  sourceLabel: string;
}

export type CandidateLevel = "Beginner" | "Intermediate" | "Advanced";
export type InterviewVerdict = "SELECTED" | "REJECTED";

export interface InterviewTurn {
  id: string;
  speaker: "AI" | "CANDIDATE";
  text: string;
  requirementId: string;
  hintUsed?: boolean;
  explanation?: string;
  timestampMs: number;
}

export interface RubricEvaluationItem {
  requirementId: string;
  label: string;
  score: number; // 0-100
  evidence: string;
  feedback: string;
  linkedMilestoneId?: string;
  linkedMilestoneTitle?: string;
}

export interface MockInterviewRecord {
  id: string;
  userId?: string;
  mode?: "JD" | "DOMAIN";
  domain?: string;
  jobId?: string;
  difficulty: DifficultyTier;
  detectedLevel?: CandidateLevel;
  verdict?: InterviewVerdict;
  verdictReasons?: string[];
  whatToLearnNext?: string[];
  parsedJd: ParsedJDSchema;
  durationSeconds: number;
  turns: InterviewTurn[];
  overallScore: number;
  rubric: RubricEvaluationItem[];
  roadmapGapIds: string[];
  summary: string;
  createdAt: string;
}

export interface BookSlide {
  index: number;
  title: string;
  bullets: string[];
  narrationEn: string;
  narrationHi: string;
  citationTag: string;
  durationSec: number;
  diagramType: "flow" | "layers" | "comparison" | "timeline";
}

export interface BookEpisode {
  id: string;
  episodeNumber: number;
  title: string;
  durationMin: number;
  pageRange: string | null;
  summary: string;
  slides: BookSlide[];
  vttEnglish: string;
  vttHinglish: string;
}

export interface BookProjectRecord {
  id: string;
  title: string;
  author: string;
  sourceType: "PDF_UPLOAD" | "TITLE_RESEARCH";
  totalPages: number;
  languageMode: LanguageMode;
  tierLabel: string;
  targetMinutes: number;
  episodeCount: number;
  strategy: string;
  status: "COMPLETED" | "RENDERING" | "QUEUED";
  groundingNotice: string;
  extractedConcepts: string[];
  syncedModules: Array<"roadmaps" | "chat" | "mock-interview">;
  episodes: BookEpisode[];
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  language: ChatLanguage;
  citations?: string[];
  quickLinks?: Array<{ label: string; href: string }>;
  createdAt: string;
}

export interface AppAlert {
  id: string;
  category: "DEADLINE" | "HACKATHON" | "UPDATE" | "SYNC";
  severity: "urgent" | "info" | "success";
  title: string;
  message: string;
  href?: string;
  createdAt: string;
  read: boolean;
}

export interface SyncQueueItem {
  id?: number;
  clientEventId: string;
  mutationType:
    | "BOOKMARK_TOGGLE"
    | "APPLICATION_UPDATE"
    | "MILESTONE_TOGGLE"
    | "HACKATHON_PIN"
    | "INTERVIEW_SAVE"
    | "BOOK_SYNC";
  payload: Record<string, unknown>;
  createdAt: string;
  retries: number;
  status: "pending" | "syncing" | "failed";
}
