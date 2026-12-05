import "server-only";
import { prisma } from "@/lib/prisma";
import { JUDGING_LOCK_KEY } from "@/lib/scoring";
import { CRITERIA } from "@/lib/site";
import { weightedTotal } from "@/lib/scoring";
import { audit } from "@/lib/audit";
import type { ScoreInput } from "@/lib/validation";

/** True once results are finalised: judges can no longer change scores. */
export async function isJudgingLocked(): Promise<boolean> {
  const row = await prisma.setting.findUnique({ where: { key: JUDGING_LOCK_KEY } });
  return row?.value === "true";
}

/**
 * Upserts one judge's score for one team. The total is always recomputed here
 * from the raw criteria — callers' totals are never trusted. `overriddenById`
 * is set when a super admin writes on a judge's behalf.
 */
export async function saveScore(opts: {
  judgeId: string;
  input: ScoreInput;
  actor: { id: string; email: string };
  overridden: boolean;
}) {
  const { judgeId, input, actor, overridden } = opts;
  const criteria = Object.fromEntries(CRITERIA.map((c) => [c.key, Number(input[c.key])]));
  const total = weightedTotal(criteria);

  const before = await prisma.score.findUnique({
    where: { judgeId_teamId: { judgeId, teamId: input.teamId } },
    select: { id: true, totalWeightedScore: true },
  });

  const data = {
    criteria,
    totalWeightedScore: total,
    comments: input.comments,
    overriddenById: overridden ? actor.id : null,
  };
  // A judge's submission is final: only the admin override may write over an
  // existing row. create() relies on the (judgeId, teamId) unique index so two
  // racing submits cannot both succeed.
  let score: { id: string; totalWeightedScore: number };
  if (overridden) {
    score = await prisma.score.upsert({
      where: { judgeId_teamId: { judgeId, teamId: input.teamId } },
      create: { judgeId, teamId: input.teamId, ...data },
      update: data,
      select: { id: true, totalWeightedScore: true },
    });
  } else {
    if (before) throw new AlreadySubmittedError();
    try {
      score = await prisma.score.create({
        data: { judgeId, teamId: input.teamId, ...data },
        select: { id: true, totalWeightedScore: true },
      });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") throw new AlreadySubmittedError();
      throw e;
    }
  }

  await audit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: `${overridden ? "score.override" : "score"}.${before ? "update" : "create"}`,
    entityType: "score",
    entityId: score.id,
    before: before ? { totalWeightedScore: before.totalWeightedScore } : undefined,
    after: { teamId: input.teamId, judgeId, totalWeightedScore: score.totalWeightedScore },
  });

  return { score, created: !before };
}

/** Tracks a judge is responsible for. Judges are scoped by track, not by team. */
export async function judgeTrackIds(panelId: string): Promise<string[]> {
  const rows = await prisma.assignment.findMany({
    where: { panelId, trackId: { not: null } },
    select: { trackId: true },
  });
  return rows.map((r) => r.trackId!);
}

/** True when the team sits in one of the judge's assigned tracks. */
export async function canJudgeTeam(panelId: string, teamId: string): Promise<boolean> {
  const trackIds = await judgeTrackIds(panelId);
  if (trackIds.length === 0) return false;
  const team = await prisma.team.findFirst({
    where: { id: teamId, trackId: { in: trackIds }, status: { not: "DISQUALIFIED" } },
    select: { id: true },
  });
  return Boolean(team);
}

export class AlreadySubmittedError extends Error {
  constructor() {
    super("You have already submitted marks for this team. Only an admin can edit them.");
    this.name = "AlreadySubmittedError";
  }
}
