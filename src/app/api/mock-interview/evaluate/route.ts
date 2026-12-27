import { NextResponse } from "next/server";
import { z } from "zod";
import { evaluateInterviewGrounded, ParsedJDSchemaValidator } from "@/lib/jd-grounding";

const EvalRequestSchema = z.object({
  parsedJd: ParsedJDSchemaValidator,
  difficulty: z.enum(["SIMPLE", "MEDIUM", "HIGH"]),
  turns: z.array(
    z.object({
      id: z.string(),
      speaker: z.enum(["AI", "CANDIDATE"]),
      text: z.string(),
      requirementId: z.string(),
      hintUsed: z.boolean().optional(),
      timestampMs: z.number(),
    })
  ),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = EvalRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid interview evaluation payload" }, { status: 400 });
    }

    const result = evaluateInterviewGrounded(
      parsed.data.parsedJd,
      parsed.data.turns,
      parsed.data.difficulty
    );

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Evaluation failed" }, { status: 500 });
  }
}
