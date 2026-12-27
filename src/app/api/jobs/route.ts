import { NextResponse } from "next/server";
import { getServerStore } from "@/lib/store";
import { isNonMedicalEngineeringListing } from "@/lib/utils";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const track = searchParams.get("track");
  const tier = searchParams.get("tier");
  const year = searchParams.get("year");
  const q = searchParams.get("q")?.toLowerCase().trim() ?? "";

  const store = getServerStore();
  let jobs = store.jobs.filter(isNonMedicalEngineeringListing);

  if (tier === "FAANG") {
    jobs = jobs.filter((j) => j.companyTier === "FAANG");
  }
  if (track && track !== "ALL") {
    jobs = jobs.filter((j) => j.track === track);
  }
  if (year && year !== "ALL") {
    const yr = Number(year);
    if (!Number.isNaN(yr)) {
      jobs = jobs.filter((j) => j.eligibleYears.includes(yr));
    }
  }
  if (q) {
    jobs = jobs.filter(
      (j) =>
        j.company.toLowerCase().includes(q) ||
        j.role.toLowerCase().includes(q) ||
        j.requiredSkills.some((s) => s.toLowerCase().includes(q)) ||
        j.location.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({
    jobs,
    policy: "Medical, healthcare, pharma, and clinical roles are strictly excluded.",
    total: jobs.length,
  });
}
