import "server-only";
import { sendEmail, toHtml } from "@/lib/email/send";

type Person = { name: string; email: string; phone: string; branchYear: string };
export type MemberChange = { before: Person; after: Person; isLead: boolean };

const FIELDS: [keyof Person, string][] = [
  ["name", "Name"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["branchYear", "Branch / year"],
];

/** Human-readable list of what changed; empty when nothing did. */
export function describeChanges(opts: {
  members: MemberChange[];
  added: Person[];
  removed: Person[];
}): string[] {
  const lines: string[] = [];
  for (const p of opts.added) lines.push(`Added member: ${p.name} (${p.email})`);
  for (const p of opts.removed) lines.push(`Removed member: ${p.name} (${p.email})`);
  for (const m of opts.members) {
    for (const [key, label] of FIELDS) {
      if (m.before[key] !== m.after[key]) {
        lines.push(`${m.before.name || m.after.name} — ${label}: "${m.before[key] || "—"}" → "${m.after[key] || "—"}"`);
      }
    }
  }
  return lines;
}

/**
 * Tells everyone affected that their registration details were corrected: the
 * team leader, and any member whose own details changed — at their new address
 * and, if the email itself changed, the old one too, so a wrong or hijacked
 * change is noticed by the person it was taken from.
 */
export async function sendRegistrationChangeEmails(opts: {
  teamName: string;
  teamCode: string;
  eventName: string;
  changes: string[];
  members: MemberChange[];
  added: Person[];
  removed: Person[];
  leaderEmail: string | null;
}): Promise<{ sent: number; failed: number }> {
  const recipients = new Set<string>();
  if (opts.leaderEmail) recipients.add(opts.leaderEmail.toLowerCase());
  for (const m of opts.members) {
    const changed = FIELDS.some(([k]) => m.before[k] !== m.after[k]);
    if (!changed) continue;
    recipients.add(m.after.email.toLowerCase());
    recipients.add(m.before.email.toLowerCase());
  }

  // Someone added to or removed from the team should hear about it too.
  for (const p of [...opts.added, ...opts.removed]) recipients.add(p.email.toLowerCase());

  const body = `Hi,

The team members on your registration were updated by the TechSiege organisers.

Team: ${opts.teamName}
Team code: ${opts.teamCode}
Event: ${opts.eventName}

What changed:
${opts.changes.map((c) => `- ${c}`).join("\n")}

If this is what you asked for, no action is needed. If you did not request this change, or anything above is wrong, reply to this email right away.

Note: tickets sent earlier still show the old details. We will re-send updated tickets where needed.

TechSiege Operations`;

  let sent = 0;
  let failed = 0;
  for (const to of recipients) {
    const result = await sendEmail({
      to,
      subject: `TechSiege 2026 — Team details updated (${opts.teamCode})`,
      html: toHtml(body),
    });
    if (result.status === "FAILED" || result.status === "BOUNCED") failed++;
    else sent++;
  }
  return { sent, failed };
}
