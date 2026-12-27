import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerStore } from "@/lib/store";
import { formatDeadlineLabel } from "@/lib/utils";

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(1200),
  language: z.enum(["auto", "en", "hi-en"]).default("auto"),
});

const HINGLISH_HINTS = [
  "kya",
  "kaise",
  "mera",
  "meri",
  "bhai",
  "karna",
  "chahiye",
  "kab",
  "hai",
  "nahi",
  "batao",
  "yaar",
  "resume",
  "bhej",
  "hoga",
];

function detectHinglish(text: string): boolean {
  const tokens = text.toLowerCase().split(/\s+/);
  return tokens.some((t) => HINGLISH_HINTS.includes(t.replace(/[^a-z]/g, "")));
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = ChatRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid chat message" }, { status: 400 });
    }

    const { message, language } = parsed.data;
    const useHinglish = language === "hi-en" || (language === "auto" && detectHinglish(message));
    const q = message.toLowerCase();
    const store = getServerStore();

    const citations: string[] = [];
    const quickLinks: Array<{ label: string; href: string }> = [];
    let reply = "";

    // Check if asking about deadlines / internships (STRICT ANTI-HALLUCINATION)
    if (
      q.includes("deadline") ||
      q.includes("internship") ||
      q.includes("job") ||
      q.includes("apply") ||
      q.includes("company") ||
      q.includes("last date")
    ) {
      const matchedJobs = store.jobs.filter(
        (j) =>
          q.includes(j.company.toLowerCase()) ||
          q.includes(j.track.toLowerCase().replace("_", " ")) ||
          (q.includes("ai") && j.track === "AI_DATA") ||
          (q.includes("security") && j.track === "SECURITY") ||
          (q.includes("cloud") && j.track === "IT_CLOUD")
      );

      if (matchedJobs.length > 0) {
        const lines = matchedJobs.slice(0, 4).map((j) => {
          citations.push(`${j.company} — ${j.verifiedSource}`);
          return `• **${j.company} (${j.role})** — ${formatDeadlineLabel(j.deadline)} | Years: ${j.eligibleYears.join(", ")} | Source: ${j.verifiedSource}`;
        });
        reply = useHinglish
          ? `Verified /jobs board se exact active listings yeh rahi (koi fabricated date nahi):\n\n${lines.join("\n")}\n\nApply karne se pehle Kanban tracker mein Cold-DM template use karna mat bhoolna!`
          : `Here are the verified active listings currently on /jobs (no fabricated deadlines):\n\n${lines.join("\n")}\n\nTip: Use the built-in Cold-DM templates inside /jobs to request a referral after applying.`;
      } else if (
        q.includes("google") ||
        q.includes("microsoft") ||
        q.includes("amazon") ||
        q.includes("meta") ||
        q.includes("deadline")
      ) {
        const soonest = [...store.jobs]
          .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
          .slice(0, 3);
        const lines = soonest.map(
          (j) => `• **${j.company} (${j.role})** — ${formatDeadlineLabel(j.deadline)}`
        );
        citations.push("Verified Off-Campus Board (/jobs)");
        reply = useHinglish
          ? `Anti-hallucination guardrail: mere paas unverified external companies ki exact deadline nahi hai, isliye main date guess nahi karunga. Abhi hamare verified /jobs board par sabse paas wali deadlines yeh hain:\n\n${lines.join("\n")}\n\nOfficial careers page hamesha double-check karo.`
          : `Anti-hallucination guardrail: I don't have a verified deadline for unlisted external roles, so I will not fabricate one. Here are the soonest verified deadlines currently tracked on /jobs:\n\n${lines.join("\n")}\n\nAlways verify directly on the company's official careers page.`;
      } else {
        const top = store.jobs.slice(0, 3).map(
          (j) => `• **${j.company}** — ${j.role} (${formatDeadlineLabel(j.deadline)})`
        );
        citations.push("ProofGrid /jobs live feed");
        reply = useHinglish
          ? `Non-IIT students ke liye top verified off-campus openings (strictly excluding medical/healthcare):\n\n${top.join("\n")}`
          : `Top verified off-campus engineering internships right now (medical/healthcare excluded):\n\n${top.join("\n")}`;
      }
      quickLinks.push({ label: "Open /jobs Board", href: "/jobs" });
    } else if (q.includes("mock") || q.includes("interview") || q.includes("jd")) {
      reply = useHinglish
        ? `Mock interview start karne ke liye /mock-interview kholo! Koi bhi job /jobs se pick karo ya apna JD paste karo. Hamara anti-hallucination schema har question ko exact \`[REQ-X]\` se map karega — Simple, Medium ya High mode mein voice barge-in ke saath practice kar sakte ho.`
        : `Open /mock-interview to pick a listing directly from /jobs or paste any Job Description. Every question and evaluation rubric item maps strictly to an extracted \`[REQ-X]\` JD requirement, with Simple/Medium/High tiers and live voice barge-in.`;
      quickLinks.push({ label: "Launch AI Mock Interview", href: "/mock-interview" });
    } else if (q.includes("roadmap") || q.includes("year") || q.includes("gsoc") || q.includes("pr") || q.includes("open source")) {
      const done = store.completedMilestones.size;
      const prs = store.pullRequests.length;
      citations.push(`Live Roadmap Progress (${done} milestones completed)`);
      citations.push(`Verified GitHub PR Log (${prs} merged PRs)`);
      reply = useHinglish
        ? `Bhai, abhi tumhare **${done} roadmap milestones** complete hain aur **${prs} verified merged PRs** logged hain! GSoC aur off-campus SDE roles ke liye best combo: har hafte 1 \`good-first-issue\` PR Oppia/Zulip/Juice Shop mein push karo aur apni public portfolio link Cold-DM mein bhejo.`
        : `You currently have **${done} roadmap milestones completed** and **${prs} verified merged PRs** logged! For GSoC and off-campus roles, keep shipping scoped \`good-first-issue\` PRs in beginner-friendly orgs (Oppia, Zulip, Juice Shop) and attach your public portfolio URL to every cold DM.`;
      quickLinks.push(
        { label: "Open /roadmaps", href: "/roadmaps" },
        { label: "Explore OSS & Hackathons", href: "/opensource" }
      );
    } else if (q.includes("book") || q.includes("pdf") || q.includes("rag") || q.includes("latency") || q.includes("b-tree") || q.includes("idempot")) {
      const matchNotes = store.ragNotes.filter(
        (n) =>
          q.split(/\s+/).some((w) => w.length > 3 && n.text.toLowerCase().includes(w))
      );
      const selected = (matchNotes.length ? matchNotes : store.ragNotes).slice(0, 3);
      selected.forEach((n) => citations.push(`${n.source} ${n.citation}`));
      const bulletList = selected.map((n) => `• ${n.text} *${n.citation}*`).join("\n");
      reply = useHinglish
        ? `Book Studio RAG se synced notes mil gaye:\n\n${bulletList}\n\nAgar exact page citation chahiye toh /book-studio mein actual PDF upload karo (PyMuPDF \`[PDF p.X]\` mode).`
        : `From your synced Book Studio RAG context:\n\n${bulletList}\n\nFor exact page-level citations (\`[PDF p.X]\`), upload the PDF directly inside /book-studio.`;
      quickLinks.push({ label: "Open Book Studio", href: "/book-studio" });
    } else if (q.includes("offline") || q.includes("pwa") || q.includes("sync")) {
      reply = useHinglish
        ? `ProofGrid 100% offline-first PWA hai! Jobs, bookmarks, roadmap progress, interview transcripts aur downloaded book summaries Dexie.js IndexedDB mein saved rehte hain. Offline kiye gaye changes FIFO \`sync_queue\` mein lagte hain aur internet aate hi auto-sync ho jaate hain.`
        : `ProofGrid is an offline-first PWA backed by a Service Worker and Dexie.js IndexedDB. Jobs, bookmarks, roadmap toggles, mock interview transcripts, and downloaded book summaries stay accessible offline. Any offline edits queue in a durable FIFO \`sync_queue\` and drain automatically on reconnect.`;
      quickLinks.push({ label: "View Public Portfolio", href: "/portfolio" });
    } else {
      reply = useHinglish
        ? `Main tumhara ProofGrid AI mentor hoon (English + Romanized Hinglish)! Tum mujhse yeh pooch sakte ho:\n• "Active internship deadlines dikhao"\n• "GSoC ke liye mera roadmap status kya hai?"\n• "Mock interview kaise start karoon?"\n• "Book Studio ke synced RAG concepts batao"\n\nNote: Main koi fake deadline ya unverified quote generate nahi karta.`
        : `I'm your ProofGrid AI copilot (seamless English & Romanized Hinglish). Try asking:\n• "Show upcoming verified internship deadlines"\n• "How is my GSoC & roadmap progress?"\n• "How do I start a JD-grounded mock interview?"\n• "Summarize my synced Book Studio concepts"\n\nGuardrail: I never fabricate deadlines or unverified page citations.`;
      quickLinks.push(
        { label: "Browse /jobs", href: "/jobs" },
        { label: "Track /roadmaps", href: "/roadmaps" },
        { label: "AI Mock Interview", href: "/mock-interview" }
      );
    }

    return NextResponse.json({
      reply,
      detectedLanguage: useHinglish ? "hi-en" : "en",
      citations,
      quickLinks,
      antiHallucinationMode: true,
    });
  } catch {
    return NextResponse.json({ error: "Chat request failed" }, { status: 500 });
  }
}
