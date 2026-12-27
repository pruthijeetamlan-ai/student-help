/**
 * ProofGrid — Prisma Seed Script (for PostgreSQL + pgvector)
 * Strictly excludes medical/healthcare roles. Focuses on SDE, AI/Data, Security, IT/Cloud, Growth.
 * Run with: npx tsx prisma/seed.ts
 */

import { seedJobs, seedRoadmaps, seedRepos, seedHackathons, seedMentors, demoUser } from "../src/lib/seed-data";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log("DATABASE_URL not set. Skipping remote Postgres seed; app uses built-in local seed store.");
    return;
  }
  const pkg = "@prisma/client";
  const { PrismaClient } = (await import(pkg)) as {
    PrismaClient: new () => {
      user: { upsert: (args: unknown) => Promise<unknown> };
      jobListing: { upsert: (args: unknown) => Promise<unknown> };
      roadmapTrack: { upsert: (args: unknown) => Promise<{ id: string }> };
      roadmapMilestone: { upsert: (args: unknown) => Promise<unknown> };
      openSourceRepo: { upsert: (args: unknown) => Promise<unknown> };
      hackathon: { upsert: (args: unknown) => Promise<unknown> };
      mentor: { upsert: (args: unknown) => Promise<unknown> };
      $disconnect: () => Promise<void>;
    };
  };
  const prisma = new PrismaClient();

  try {
    await prisma.user.upsert({
      where: { username: demoUser.username },
      update: {},
      create: {
        id: demoUser.id,
        email: demoUser.email,
        username: demoUser.username,
        name: demoUser.name,
        college: demoUser.college,
        academicYear: demoUser.academicYear,
        gradYear: demoUser.gradYear,
        targetTrack: "SDE",
        githubUsername: demoUser.githubUsername,
        reputationScore: demoUser.reputationScore,
        bio: demoUser.bio,
      },
    });

    for (const job of seedJobs) {
      await prisma.jobListing.upsert({
        where: { id: job.id },
        update: {
          deadline: job.deadline ? new Date(job.deadline) : new Date("2099-12-31T00:00:00.000Z"),
          isActive: job.isActive,
        },
        create: {
          id: job.id,
          company: job.company,
          role: job.role,
          track: job.track,
          location: job.location,
          remote: job.remote,
          stipendMonthlyInr: job.stipendMonthlyInr,
          eligibleYears: job.eligibleYears,
          requiredSkills: job.requiredSkills,
          preferredSkills: job.preferredSkills,
          responsibilities: job.responsibilities,
          tools: job.tools,
          applyUrl: job.applyUrl,
          verifiedSource: job.verifiedSource,
          deadline: job.deadline ? new Date(job.deadline) : new Date("2099-12-31T00:00:00.000Z"),
          isActive: job.isActive,
          description: job.description,
        },
      });
    }

    for (const track of seedRoadmaps) {
      const dbTrack = await prisma.roadmapTrack.upsert({
        where: { slug: track.slug },
        update: { title: track.title, description: track.description },
        create: {
          slug: track.slug,
          title: track.title,
          description: track.description,
        },
      });
      for (let i = 0; i < track.milestones.length; i++) {
        const m = track.milestones[i];
        await prisma.roadmapMilestone.upsert({
          where: { id: m.id },
          update: { title: m.title, skills: m.skills },
          create: {
            id: m.id,
            trackId: dbTrack.id,
            year: m.year,
            title: m.title,
            description: m.description,
            skills: m.skills,
            powBenchmark: m.powBenchmark,
            estimatedHours: m.estimatedHours,
            sortOrder: i,
          },
        });
      }
    }

    for (const repo of seedRepos) {
      await prisma.openSourceRepo.upsert({
        where: { fullName: repo.fullName },
        update: { stars: repo.stars, goodFirstIssues: repo.goodFirstIssues },
        create: {
          id: repo.id,
          fullName: repo.fullName,
          description: repo.description,
          language: repo.language,
          track: repo.track,
          stars: repo.stars,
          goodFirstIssues: repo.goodFirstIssues,
          gsocOrg: repo.gsocOrg,
          difficulty: repo.difficulty,
          repoUrl: repo.repoUrl,
          topics: repo.topics,
        },
      });
    }

    for (const h of seedHackathons) {
      await prisma.hackathon.upsert({
        where: { id: h.id },
        update: { deadline: new Date(h.deadline) },
        create: {
          id: h.id,
          name: h.name,
          organizer: h.organizer,
          mode: h.mode,
          prizePool: h.prizePool,
          deadline: new Date(h.deadline),
          eventDate: new Date(h.eventDate),
          themes: h.themes,
          registerUrl: h.registerUrl,
          isGSoCLike: h.isGSoCLike,
        },
      });
    }

    for (const mentor of seedMentors) {
      await prisma.mentor.upsert({
        where: { id: mentor.id },
        update: { slots: mentor.slots },
        create: {
          id: mentor.id,
          name: mentor.name,
          company: mentor.company,
          role: mentor.role,
          almaMater: mentor.almaMater,
          track: mentor.track,
          sessionMinutes: mentor.sessionMinutes,
          priceInr: mentor.priceInr,
          rating: mentor.rating,
          sessionsDone: mentor.sessionsDone,
          slots: mentor.slots,
          bio: mentor.bio,
        },
      });
    }

    console.log("Seeded ProofGrid PostgreSQL database successfully.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
