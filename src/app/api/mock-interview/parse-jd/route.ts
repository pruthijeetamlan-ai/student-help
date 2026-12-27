import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJobDescriptionStrict } from "@/lib/jd-grounding";
import { getServerStore } from "@/lib/store";

const RequestSchema = z.object({
  jobId: z.string().optional(),
  rawText: z.string().optional(),
  role: z.string().optional(),
  company: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = RequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid JD payload" }, { status: 400 });
    }

    const { jobId, rawText, role, company } = parsed.data;
    const store = getServerStore();

    if (jobId) {
      const job = store.jobs.find((j) => j.id === jobId);
      if (!job) {
        return NextResponse.json({ error: "Job listing not found" }, { status: 404 });
      }
      const schema = parseJobDescriptionStrict({
        rawText: `${job.role} at ${job.company}\n${job.description}\n${job.responsibilities.join("\n")}`,
        role: job.role,
        company: job.company,
        explicitSkills: job.requiredSkills,
        explicitTools: job.tools,
        explicitResponsibilities: job.responsibilities,
        sourceLabel: `/jobs • ${job.company}`,
      });
      return NextResponse.json({ parsedJd: schema });
    }

    if (!rawText || rawText.trim().length < 25) {
      return NextResponse.json(
        { error: "Please paste at least 25 characters of a Job Description or select a job from /jobs." },
        { status: 400 }
      );
    }

    const schema = parseJobDescriptionStrict({
      rawText,
      role,
      company,
      sourceLabel: "Uploaded / Pasted JD",
    });

    return NextResponse.json({ parsedJd: schema });
  } catch {
    return NextResponse.json({ error: "JD parsing failed" }, { status: 500 });
  }
}
