import { NextResponse } from "next/server";
import { z } from "zod";
import { guard, fail, zodFail } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { sendEmail, toHtml } from "@/lib/email/send";
import { findFestEvent, teamSizeLimits } from "@/lib/fest-events";
import { audit } from "@/lib/audit";
import { describeChanges, sendRegistrationChangeEmails } from "@/lib/email/registration-change";

const inputSchema = z.object({ decision: z.enum(["VERIFY", "REJECT"]) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard("teams", "write");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return zodFail(parsed.error);

  const rows = await prisma.$queryRaw<{ team_name: string; team_code: string; event_slug: string | null; institution: string; payment_screenshot_path: string; full_name: string | null; email: string | null }[]>`
    SELECT t.team_name, t.team_code, t.event_slug, t.institution, t.payment_screenshot_path, m.full_name, m.email
    FROM public.teams t
    LEFT JOIN public.members m ON m.team_id = t.id AND m.is_lead = true
    WHERE t.id = ${id}
    LIMIT 1
  `;
  const team = rows[0];
  if (!team) return fail(404, "Registration not found.");

  if (parsed.data.decision === "REJECT") {
    await prisma.$executeRaw`UPDATE public.teams SET registration_status = 'PAYMENT_REJECTED', payment_status = 'REJECTED', updated_at = now() WHERE id = ${id}`;
    return NextResponse.json({ ok: true, emailSent: false, message: "Payment marked as rejected." });
  }
  if (!team.payment_screenshot_path) return fail(422, "No payment receipt was uploaded for this registration.");
  if (!team.email) return fail(422, "No team-leader email is available for this registration.");

  await prisma.$executeRaw`UPDATE public.teams SET registration_status = 'CONFIRMED', payment_status = 'VERIFIED', verified_at = now(), verified_by = ${auth.actor.email}, rejection_reason = '', updated_at = now() WHERE id = ${id}`;
  const firstName = (team.full_name ?? "there").trim().split(/\s+/)[0] || "there";
  const festEvent = findFestEvent(team.event_slug ?? "");
  const eventLine = festEvent ? `Event: ${festEvent.name}\n` : "";
  // Every event runs its own WhatsApp group: briefs, timings and last-minute
  // changes go out there, so joining is the one action the team must take now.
  // An event without a group link yet falls back to "we will share it", so the
  // mail never promises a link it cannot give.
  const groupBlock = festEvent?.whatsappLink
    ? `Next step — join the official ${festEvent.name} WhatsApp group. All event briefs, timings and updates are shared only there, so please join now and keep at least the team leader in it until the event ends.\n\n${festEvent.whatsappLink}`
    : `Next step — the official WhatsApp group link for your event will be sent to you shortly. All event briefs, timings and updates are shared only there, so please join as soon as you receive it.`;
  const body = `Hi ${firstName},\n\nYour payment has been verified and your registration for TechSiege 2026 is confirmed.\n\nTeam: ${team.team_name}\nTeam code: ${team.team_code}\n${eventLine}College: ${team.institution}\n\n${groupBlock}\n\nPlease bring your college ID and quote your team code at the event desk. Final event instructions will be shared shortly.\n\nTechSiege Operations`;
  const sent = await sendEmail({ to: team.email, subject: "TechSiege 2026 — Registration confirmed", html: toHtml(body) });
  await prisma.$executeRaw`UPDATE public.teams SET confirmation_email_status = ${sent.status === "SENT" ? "SENT" : "FAILED"} WHERE id = ${id}`;
  return NextResponse.json({ ok: true, emailSent: sent.status === "SENT", message: sent.status === "SENT" ? "Final confirmation email sent to the team leader." : sent.error ?? "Payment verified, but email delivery failed." });
}

/* ───────────────────────── edit team details ───────────────────────── */

const editSchema = z.object({
  members: z
    .array(
      z.object({
        /** Absent for a member being added. */
        id: z.string().min(1).optional(),
        name: z.string().trim().min(2, "Enter every member's name").max(100),
        email: z.email("Enter a valid email").max(254).transform((e) => e.trim().toLowerCase()),
        phone: z.string().trim().min(5, "Enter a phone number").max(20),
        branchYear: z.string().trim().max(120).default(""),
      }),
    )
    .min(1)
    .max(8),
});

type MemberRow = { id: string; full_name: string; email: string; phone: string; branch_year: string; is_lead: boolean };

/**
 * Admin correction of a registration: each member's name / email / phone /
 * branch. Team-level fields (name, college, city) are not editable here. Members are edited in place (matched
 * by id) so a swap-in is just overwriting that person's details; adding or
 * removing people is deliberately not offered here.
 *
 * public.* is the source of truth. If the team was already synced into ops it
 * is mirrored there too, so the ticket page and check-in desk show the new
 * names without a re-sync.
 */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard("teams", "write");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const parsed = editSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return zodFail(parsed.error);
  const input = parsed.data;

  const teams = await prisma.$queryRaw<{ team_name: string; team_code: string; event_slug: string | null; institution: string }[]>`
    SELECT team_name, team_code, event_slug, institution FROM public.teams WHERE id = ${id}::uuid LIMIT 1`;
  const before = teams[0];
  if (!before) return fail(404, "Registration not found.");

  const current = await prisma.$queryRaw<MemberRow[]>`
    SELECT id::text, full_name, email, phone, branch_year, is_lead FROM public.members WHERE team_id = ${id}::uuid`;
  const byId = new Map(current.map((m) => [m.id, m]));
  const kept = input.members.filter((m) => m.id);
  const added = input.members.filter((m) => !m.id);
  if (kept.some((m) => !byId.has(m.id!))) return fail(422, "A member does not belong to this team.");
  if (new Set(kept.map((m) => m.id)).size !== kept.length) return fail(422, "A member appears twice.");

  const keptIds = new Set(kept.map((m) => m.id!));
  const removed = current.filter((m) => !keptIds.has(m.id));
  if (removed.some((m) => m.is_lead)) {
    return fail(422, "The team leader cannot be removed — edit their details to hand over the role.");
  }
  const { min, max } = teamSizeLimits(before.event_slug);
  if (input.members.length < min || input.members.length > max) {
    return fail(422, `This event needs ${min === max ? min : `${min}–${max}`} members per team.`);
  }

  const emails = input.members.map((m) => m.email);
  if (new Set(emails).size !== emails.length) return fail(422, "Two members have the same email.");

  // Emails are unique across every team (public.members_email_unique), so
  // check up front and say whose email it is. This team's own current members
  // are excluded: a removed member's address may be reused in the same save.
  const ownIds = current.map((m) => m.id);
  const clash = await prisma.$queryRaw<{ email: string }[]>`
    SELECT email FROM public.members
    WHERE lower(email) = ANY(${emails}::text[]) AND id::text <> ALL(${ownIds}::text[]) LIMIT 1`;
  if (clash[0]) return fail(409, `${clash[0].email} is already registered on another team.`);

  const opsTeam = await prisma.team.findUnique({ where: { sourceRef: id }, select: { id: true } });
  const opsParticipants = opsTeam
    ? await prisma.participant.findMany({ where: { teamId: opsTeam.id }, select: { id: true, email: true } })
    : [];
  if (opsTeam) {
    const taken = await prisma.participant.findFirst({
      where: { email: { in: emails }, OR: [{ teamId: { not: opsTeam.id } }, { teamId: null }] },
      select: { email: true },
    });
    if (taken) return fail(409, `${taken.email} already belongs to a participant on another team.`);
  }

  const person = (m: MemberRow) => ({ name: m.full_name, email: m.email, phone: m.phone, branchYear: m.branch_year });
  const memberChanges = kept.map((m) => {
    const old = byId.get(m.id!)!;
    return {
      isLead: old.is_lead,
      before: person(old),
      after: { name: m.name, email: m.email, phone: m.phone, branchYear: m.branchYear },
    };
  });
  const addedPeople = added.map((m) => ({ name: m.name, email: m.email, phone: m.phone, branchYear: m.branchYear }));
  const removedPeople = removed.map(person);
  const changes = describeChanges({ members: memberChanges, added: addedPeople, removed: removedPeople });
  if (changes.length === 0) return NextResponse.json({ ok: true, unchanged: true, mirrored: false });

  // A direct row-by-row update cannot swap two members' email addresses:
  // the first UPDATE collides with the second member before their address has
  // been moved. Give every changing member a transaction-local placeholder,
  // then write all final addresses after the unique slots have been released.
  const changingEmails = kept.filter((m) => {
    const old = byId.get(m.id!)!;
    return old.email.toLowerCase() !== m.email;
  });

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`UPDATE public.teams SET updated_at = now() WHERE id = ${id}::uuid`;
      // Order matters for the unique-email index: free removed addresses first,
      // park changing addresses, then apply final values and insert newcomers.
      for (const m of removed) {
        await tx.$executeRaw`DELETE FROM public.members WHERE id = ${m.id}::uuid AND team_id = ${id}::uuid`;
      }
      for (const m of changingEmails) {
        const placeholder = `registration-edit+${m.id}@invalid.local`;
        await tx.$executeRaw`UPDATE public.members SET email = ${placeholder} WHERE id = ${m.id!}::uuid AND team_id = ${id}::uuid`;
      }

      // The mirrored ops.participants table also has a unique email index and
      // therefore needs the same two-phase treatment for swaps.
      if (opsTeam) {
        for (const m of changingEmails) {
          const old = byId.get(m.id!)!;
          const match = opsParticipants.find((p) => p.email.toLowerCase() === old.email.toLowerCase());
          if (match) {
            const placeholder = `registration-edit+${match.id}@invalid.local`;
            await tx.participant.update({ where: { id: match.id }, data: { email: placeholder } });
          }
        }
      }

      for (const m of kept) {
        await tx.$executeRaw`UPDATE public.members SET full_name = ${m.name}, email = ${m.email}, phone = ${m.phone}, branch_year = ${m.branchYear} WHERE id = ${m.id!}::uuid AND team_id = ${id}::uuid`;
      }
      for (const m of added) {
        await tx.$executeRaw`INSERT INTO public.members (team_id, is_lead, full_name, email, phone, branch_year) VALUES (${id}::uuid, false, ${m.name}, ${m.email}, ${m.phone}, ${m.branchYear})`;
      }
      if (opsTeam) {
        const lead = kept.find((m) => byId.get(m.id!)?.is_lead);
        await tx.team.update({
          where: { id: opsTeam.id },
          data: lead ? { contactName: lead.name, contactEmail: lead.email, contactPhone: lead.phone } : {},
        });
        for (const m of removed) {
          await tx.participant.deleteMany({ where: { teamId: opsTeam.id, email: m.email.toLowerCase() } });
        }
        for (const m of kept) {
          const old = byId.get(m.id!)!;
          const match = opsParticipants.find((p) => p.email.toLowerCase() === old.email.toLowerCase());
          if (match) {
            await tx.participant.update({
              where: { id: match.id },
              data: { name: m.name, email: m.email, phone: m.phone, year: m.branchYear },
            });
          }
        }
        for (const m of added) {
          await tx.participant.create({
            data: {
              name: m.name,
              email: m.email,
              phone: m.phone,
              college: before.institution,
              year: m.branchYear,
              role: "MEMBER",
              teamId: opsTeam.id,
            },
          });
        }
      }
    });
  } catch (error) {
    const databaseError = error as { code?: string; message?: string };
    if (
      (databaseError.code === "P2002" || databaseError.code === "P2010") &&
      /unique|duplicate/i.test(databaseError.message ?? "")
    ) {
      return fail(409, "One of these email addresses is already registered. Refresh the team and try again.");
    }
    throw error;
  }

  await audit({
    actorId: auth.actor.id,
    actorEmail: auth.actor.email,
    action: "registration.edit",
    entityType: "registration",
    entityId: id,
    before: { members: current.map((m) => ({ name: m.full_name, email: m.email, phone: m.phone })) },
    after: { members: input.members, added: addedPeople, removed: removedPeople },
  });

  // Notification is best-effort: the correction is already saved, so a mail
  // failure is reported back rather than rolling anything back.
  const newLead = memberChanges.find((m) => m.isLead);
  let email = { sent: 0, failed: 0 };
  try {
    email = await sendRegistrationChangeEmails({
      teamName: before.team_name,
      teamCode: before.team_code,
      eventName: findFestEvent(before.event_slug ?? "")?.name ?? "TechSiege 2026",
      changes,
      members: memberChanges,
      added: addedPeople,
      removed: removedPeople,
      leaderEmail: newLead?.after.email ?? null,
    });
  } catch (e) {
    console.error("[registration.edit] notification failed", e);
    email = { sent: 0, failed: 1 };
  }

  return NextResponse.json({ ok: true, mirrored: Boolean(opsTeam), email });
}
