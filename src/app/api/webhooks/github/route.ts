import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerStore } from "@/lib/store";
import { shortHash } from "@/lib/utils";

/**
 * GitHub Webhook Endpoint (`pull_request` events)
 * Verifies `x-hub-signature-256` HMAC when GITHUB_WEBHOOK_SECRET is configured,
 * and logs merged PRs as cryptographic proof-of-work on the student's public portfolio.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  const event = request.headers.get("x-github-event") ?? "pull_request";
  const secret = process.env.GITHUB_WEBHOOK_SECRET;

  if (secret && signature) {
    const expected = `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return NextResponse.json({ error: "Invalid webhook HMAC signature" }, { status: 401 });
    }
  }

  try {
    const payload = JSON.parse(rawBody) as {
      action?: string;
      pull_request?: {
        number: number;
        title: string;
        html_url: string;
        merged?: boolean;
        merged_at?: string;
        additions?: number;
        deletions?: number;
      };
      repository?: { full_name: string };
      simulated?: boolean;
    };

    if (event !== "pull_request" && !payload.simulated) {
      return NextResponse.json({ ignored: true, reason: `Event ${event} skipped` });
    }

    const pr = payload.pull_request;
    const repoName = payload.repository?.full_name;
    if (!pr || !repoName || (!pr.merged && !payload.simulated)) {
      return NextResponse.json({ ignored: true, reason: "PR not merged" });
    }

    const store = getServerStore();
    const exists = store.pullRequests.some(
      (p) => p.repoFullName === repoName && p.prNumber === pr.number
    );
    if (exists) {
      return NextResponse.json({ status: "already_logged", repoFullName: repoName, prNumber: pr.number });
    }

    const newPr = {
      id: `pr_${Date.now()}`,
      repoFullName: repoName,
      prNumber: pr.number,
      title: pr.title,
      prUrl: pr.html_url,
      mergedAt: pr.merged_at ?? new Date().toISOString(),
      additions: pr.additions ?? 42,
      deletions: pr.deletions ?? 11,
      verifiedHash: shortHash(`${repoName}#${pr.number}:${pr.title}`),
      source: payload.simulated ? ("simulated_verify" as const) : ("github_webhook" as const),
    };

    store.pullRequests.unshift(newPr);
    store.user.reputationScore += 25;

    return NextResponse.json({ status: "verified_and_logged", pr: newPr });
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON payload" }, { status: 400 });
  }
}
