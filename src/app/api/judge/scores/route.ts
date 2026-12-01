import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { fail, zodFail } from "@/lib/http";
import { getActor } from "@/lib/guards";
import { scoreSchema } from "@/lib/validation";
import { AlreadySubmittedError, canJudgeTeam, isJudgingLocked, saveScore } from "@/lib/judging";

export const dynamic = "force-dynamic";

/**
 * Judge score submission.
 *
 * Three checks matter here, in order:
 *  1. the caller is a judge (staff cannot post scores on someone's behalf),
 *  2. they hold a PanelMember record (a judge login without one is misconfigured),
 *  3. the team is in one of their assigned tracks,
 *  4. they have not already submitted for that team (submissions are final).
 *
 * The weighted total is recomputed here from the submitted raw scores. The
 * client also shows a running total, but that is a preview — if the two ever
 * disagree, the server value is what gets stored.
 */
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return fail(401, "Not signed in.");
  if (actor.role !== "JUDGE") {
    return fail(403, "Only judges can submit scores.");
  }

  const member = await prisma.panelMember.findFirst({
    where: { userId: actor.id, kind: "JUDGE" },
    select: { id: true, name: true, active: true },
  });
  if (!member || !member.active) {
    return fail(403, "Your judge record is missing or inactive.");
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail(400, "Invalid request.");
  }

  const parsed = scoreSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error as ZodError);
  const input = parsed.data;

  // Track assignment is the authorisation boundary: a judge can only score
  // teams in the tracks they were given, even with a valid guessed team id.
  if (!(await canJudgeTeam(member.id, input.teamId))) {
    return fail(403, "That team is not in one of your assigned tracks.");
  }

  if (await isJudgingLocked()) {
    return fail(423, "Judging is closed — results have been finalised.");
  }

  let result;
  try {
    result = await saveScore({ judgeId: member.id, input, actor, overridden: false });
  } catch (e) {
    if (e instanceof AlreadySubmittedError) return fail(409, e.message);
    throw e;
  }
  const { score, created } = result;

  return NextResponse.json({
    ok: true,
    score,
    created,
    total: score.totalWeightedScore,
  });
}
