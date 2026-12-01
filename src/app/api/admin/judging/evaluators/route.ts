import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { z } from "zod";
import type { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { fail, guard, zodFail } from "@/lib/http";
import { hashPassword } from "@/lib/password";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** Unambiguous alphabet (no 0/O/1/l/I) so a password read off a screen survives. */
function generatePassword(length = 12): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length }, () => chars[randomInt(chars.length)]).join("");
}

const createSchema = z.object({
  name: z.string().trim().min(2, "Enter the evaluator's name").max(120),
  email: z.email("Enter a valid email").transform((e) => e.trim().toLowerCase()),
  org: z.string().trim().max(160).default(""),
});

/**
 * One-step evaluator onboarding: creates the judge's roster record and their
 * login together, linked. Super admin only — this mints credentials.
 * The plaintext password is returned once and never stored.
 */
export async function POST(req: Request) {
  const auth = await guard("settings", "write");
  if ("response" in auth) return auth.response;

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return zodFail(parsed.error as ZodError);
  const input = parsed.data;

  if (await prisma.user.findUnique({ where: { email: input.email } })) {
    return fail(409, "An account with that email already exists.");
  }
  const roster = await prisma.panelMember.findUnique({ where: { email: input.email } });
  if (roster && (roster.userId || roster.kind !== "JUDGE")) {
    return fail(409, "That email is already on the panel with a login or as a mentor.");
  }

  const password = generatePassword();
  const passwordHash = await hashPassword(password);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { name: input.name, email: input.email, role: "JUDGE", passwordHash, active: true },
      select: { id: true, email: true },
    });
    if (roster) {
      await tx.panelMember.update({ where: { id: roster.id }, data: { userId: created.id, active: true } });
    } else {
      await tx.panelMember.create({
        data: {
          kind: "JUDGE",
          name: input.name,
          email: input.email,
          org: input.org || null,
          confirmed: true,
          userId: created.id,
        },
      });
    }
    return created;
  });

  await audit({
    actorId: auth.actor.id,
    actorEmail: auth.actor.email,
    action: "evaluator.create",
    entityType: "user",
    entityId: user.id,
    after: { email: user.email, role: "JUDGE" },
  });

  return NextResponse.json({ ok: true, email: user.email, password });
}

/** Issue a fresh password for an existing evaluator. */
export async function PATCH(req: Request) {
  const auth = await guard("settings", "write");
  if ("response" in auth) return auth.response;

  const parsed = z
    .object({ userId: z.string().min(1) })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "userId is required.");

  const user = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
    select: { id: true, email: true, role: true },
  });
  if (!user || user.role !== "JUDGE") return fail(404, "Evaluator not found.");

  const password = generatePassword();
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password) },
  });
  await audit({
    actorId: auth.actor.id,
    actorEmail: auth.actor.email,
    action: "evaluator.password_reset",
    entityType: "user",
    entityId: user.id,
  });
  return NextResponse.json({ ok: true, email: user.email, password });
}
