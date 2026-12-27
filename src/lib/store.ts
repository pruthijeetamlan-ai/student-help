/**
 * ProofGrid — Unified Server Store (Prisma-ready + in-memory persistent demo fallback)
 * Guarantees every API route and SSR/RSC render works immediately with zero setup errors.
 * Automatically enforces the strict exclusion of medical/healthcare job listings.
 */

import {
  defaultCompletedMilestones,
  demoUser,
  seedBookProjects,
  seedEndorsements,
  seedHackathons,
  seedJobs,
  seedLobbies,
  seedMentors,
  seedPeerReviews,
  seedPullRequests,
  seedRepos,
  seedRoadmaps,
} from "./seed-data";
import type {
  ApplicationRecord,
  BookProjectRecord,
  Hackathon,
  JobListing,
  Mentor,
  MentorBooking,
  MentorEndorsement,
  MockInterviewRecord,
  OpenSourceRepo,
  PeerReview,
  PullRequestLog,
  RoadmapMilestone,
  RoadmapTrack,
  TeamLobby,
  UserProfile,
} from "./types";
import { isNonMedicalEngineeringListing } from "./utils";

export interface PerUserSavedState {
  completedMilestones: string[];
  bookmarkedJobIds: string[];
  applications: Record<string, ApplicationRecord>;
  pinnedHackathonIds: string[];
  transcripts: MockInterviewRecord[];
  updatedAt: string;
}

interface ServerMemoryState {
  user: UserProfile;
  userStates: Map<string, PerUserSavedState>;
  jobs: JobListing[];
  roadmaps: RoadmapTrack[];
  customRoadmap: RoadmapTrack | null;
  repos: OpenSourceRepo[];
  pullRequests: PullRequestLog[];
  hackathons: Hackathon[];
  lobbies: TeamLobby[];
  peerReviews: PeerReview[];
  mentors: Mentor[];
  bookings: MentorBooking[];
  endorsements: MentorEndorsement[];
  bookProjects: BookProjectRecord[];
  completedMilestones: Set<string>;
  processedSyncIds: Set<string>;
  ragNotes: Array<{ source: string; text: string; citation: string }>;
}

const g = globalThis as unknown as { __proofgridState?: ServerMemoryState };

export function getServerStore(): ServerMemoryState {
  if (!g.__proofgridState) {
    g.__proofgridState = {
      user: { ...demoUser },
      userStates: new Map<string, PerUserSavedState>(),
      jobs: seedJobs.filter(isNonMedicalEngineeringListing),
      roadmaps: seedRoadmaps.map((t) => ({
        ...t,
        milestones: [...t.milestones],
      })),
      customRoadmap: null,
      repos: [...seedRepos],
      pullRequests: [...seedPullRequests],
      hackathons: [...seedHackathons],
      lobbies: [...seedLobbies],
      peerReviews: [...seedPeerReviews],
      mentors: [...seedMentors],
      bookings: [],
      endorsements: [...seedEndorsements],
      bookProjects: [...seedBookProjects],
      completedMilestones: new Set(defaultCompletedMilestones),
      processedSyncIds: new Set<string>(),
      ragNotes: seedBookProjects[0].extractedConcepts.map((c) => ({
        source: seedBookProjects[0].title,
        text: `${c} — core conceptual takeaway from ${seedBookProjects[0].title}.`,
        citation: "[Overview — no page citation]",
      })),
    };
  }
  return g.__proofgridState;
}

export function getAllMilestones(): RoadmapMilestone[] {
  return getServerStore().roadmaps.flatMap((t) => t.milestones);
}

export function addSyncedBookConceptsToRoadmaps(bookTitle: string, concepts: string[], bookId: string) {
  const store = getServerStore();
  const sdeTrack = store.roadmaps.find((t) => t.slug === "SDE") ?? store.roadmaps[0];
  if (!sdeTrack) return;
  for (const concept of concepts.slice(0, 3)) {
    const id = `book_${bookId}_${concept.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 20)}`;
    if (!sdeTrack.milestones.some((m) => m.id === id)) {
      sdeTrack.milestones.push({
        id,
        trackSlug: sdeTrack.slug,
        year: store.user.academicYear,
        title: `Study: ${concept}`,
        description: `Synced from Book Studio ("${bookTitle}"). Convert this concept into a tiny runnable demo or README note.`,
        skills: [concept],
        powBenchmark: `Write a verified explanation or mini-demo for ${concept}`,
        estimatedHours: 6,
        sourceBookId: bookId,
      });
    }
  }
}
