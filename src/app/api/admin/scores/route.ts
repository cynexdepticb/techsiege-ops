import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { fail, guard, zodFail } from "@/lib/http";
import { scoreSchema } from "@/lib/validation";
import { saveScore } from "@/lib/judging";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const overrideSchema = scoreSchema.extend({ judgeId: z.string().min(1) });

/**
 * Super-admin override: enter or correct a judge's score on their behalf.
 * Works even after judging is locked — that is the point of an override — and
 * is marked on the row and in the audit trail.
 */
export async function POST(req: Request) {
  const auth = await guard("judging", "write");
  if ("response" in auth) return auth.response;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail(400, "Invalid request.");
  }
  const parsed = overrideSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error as ZodError);
  const { judgeId, ...input } = parsed.data;

  const [judge, team] = await Promise.all([
    prisma.panelMember.findFirst({ where: { id: judgeId, kind: "JUDGE" }, select: { id: true } }),
    prisma.team.findUnique({ where: { id: input.teamId }, select: { id: true } }),
  ]);
  if (!judge) return fail(404, "Judge not found.");
  if (!team) return fail(404, "Team not found.");

  const { score, created } = await saveScore({
    judgeId,
    input,
    actor: auth.actor,
    overridden: true,
  });
  return NextResponse.json({ ok: true, score, created, total: score.totalWeightedScore });
}

export async function DELETE(req: Request) {
  const auth = await guard("judging", "write");
  if ("response" in auth) return auth.response;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail(422, "id is required.");

  const before = await prisma.score.findUnique({
    where: { id },
    select: { id: true, judgeId: true, teamId: true, totalWeightedScore: true },
  });
  if (!before) return fail(404, "Score not found.");
  await prisma.score.delete({ where: { id } });

  await audit({
    actorId: auth.actor.id,
    actorEmail: auth.actor.email,
    action: "score.delete",
    entityType: "score",
    entityId: id,
    before,
  });
  return NextResponse.json({ ok: true });
}
