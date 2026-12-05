import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, guard, zodFail } from "@/lib/http";
import { prisma } from "@/lib/prisma";

const ROUNDS = {
  FIRST_ROUND: { max: 10, evaluator: "MANUAL_EVALUATOR", action: "evaluation.first_round_score.save" },
  FINAL_ROUND: { max: 40, evaluator: "MANUAL_ADMIN", action: "evaluation.final_round_score.save" },
} as const;

const inputSchema = z
  .object({
    round: z.enum(["FIRST_ROUND", "FINAL_ROUND"]).default("FIRST_ROUND"),
    score: z.coerce.number().min(0).nullable(),
    rationale: z.string().trim().max(2000).default(""),
  })
  .superRefine((v, ctx) => {
    if (v.score !== null && v.score > ROUNDS[v.round].max) {
      ctx.addIssue({ code: "custom", path: ["score"], message: `Maximum ${ROUNDS[v.round].max}` });
    }
    if (v.score === null && v.round === "FIRST_ROUND") {
      ctx.addIssue({ code: "custom", path: ["score"], message: "Enter a score" });
    }
  });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard("judging", "write");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return zodFail(parsed.error);

  const team = await prisma.$queryRaw<{ id: string; team_code: string; team_name: string }[]>`
    SELECT id::text, team_code, team_name
    FROM public.teams
    WHERE id = ${id}::uuid AND event_slug = 'hackathon' AND registration_status <> 'CANCELLED'
    LIMIT 1
  `;
  if (!team[0]) return fail(404, "Hackathon team not found.");

  const { round, score, rationale } = parsed.data;
  const cfg = ROUNDS[round];
  const before = await prisma.$queryRaw<{ score: number; max_score: number; rationale: string }[]>`
    SELECT score::float8, max_score::int, rationale
    FROM public.hackathon_round_scores
    WHERE team_id = ${id}::uuid AND round = ${round}
    LIMIT 1
  `;
  if (score === null) {
    await prisma.$executeRaw`DELETE FROM public.hackathon_round_scores WHERE team_id = ${id}::uuid AND round = ${round}`;
  } else {
    await prisma.$executeRaw`
      INSERT INTO public.hackathon_round_scores (team_id, round, score, max_score, rationale, evaluator, updated_at)
      VALUES (${id}::uuid, ${round}, ${score}, ${cfg.max}, ${rationale}, ${cfg.evaluator}, now())
      ON CONFLICT (team_id, round) DO UPDATE SET
        score = EXCLUDED.score,
        max_score = EXCLUDED.max_score,
        rationale = CASE WHEN ${round} = 'FINAL_ROUND' AND ${rationale} = '' THEN public.hackathon_round_scores.rationale ELSE EXCLUDED.rationale END,
        evaluator = EXCLUDED.evaluator,
        updated_at = now()
    `;
  }
  const after = score === null ? null : { score, max_score: cfg.max, rationale };
  await audit({
    actorId: auth.actor.id,
    actorEmail: auth.actor.email,
    action: cfg.action,
    entityType: "team",
    entityId: id,
    before: before[0] ?? null,
    after,
  });
  return NextResponse.json({ ok: true, score: after });
}
