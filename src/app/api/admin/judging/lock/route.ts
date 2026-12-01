import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { fail, guard } from "@/lib/http";
import { audit } from "@/lib/audit";
import { JUDGING_LOCK_KEY } from "@/lib/scoring";

export const dynamic = "force-dynamic";

/** Finalise (or reopen) judging. While locked, judges cannot change scores. */
export async function POST(req: Request) {
  const auth = await guard("judging", "write");
  if ("response" in auth) return auth.response;

  const parsed = z.object({ locked: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "locked (boolean) is required.");
  const value = String(parsed.data.locked);

  await prisma.setting.upsert({
    where: { key: JUDGING_LOCK_KEY },
    create: { key: JUDGING_LOCK_KEY, value, updatedBy: auth.actor.email },
    update: { value, updatedBy: auth.actor.email },
  });
  await audit({
    actorId: auth.actor.id,
    actorEmail: auth.actor.email,
    action: parsed.data.locked ? "judging.lock" : "judging.unlock",
    entityType: "setting",
    entityId: JUDGING_LOCK_KEY,
  });
  return NextResponse.json({ ok: true, locked: parsed.data.locked });
}
