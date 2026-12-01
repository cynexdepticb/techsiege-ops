import { prisma } from "@/lib/prisma";
import { guard } from "@/lib/http";
import { CRITERIA } from "@/lib/site";
import { readCriteria } from "@/lib/scoring";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  let s = String(v ?? "");
  // Neutralise spreadsheet formula injection from free-text fields.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/** Leaderboard CSV: one row per team, ranked, with per-criterion means. */
export async function GET() {
  const auth = await guard("judging");
  if ("response" in auth) return auth.response;

  const teams = await prisma.team.findMany({
    where: { status: { not: "DISQUALIFIED" }, scores: { some: {} } },
    select: {
      code: true,
      name: true,
      college: true,
      track: { select: { name: true } },
      scores: { select: { totalWeightedScore: true, criteria: true } },
    },
  });

  const rows = teams
    .map((t) => {
      const n = t.scores.length;
      const avg = t.scores.reduce((s, x) => s + x.totalWeightedScore, 0) / n;
      const means = CRITERIA.map(
        (c) => t.scores.reduce((s, x) => s + (readCriteria(x.criteria)[c.key] ?? 0), 0) / n,
      );
      return { t, n, avg, means };
    })
    .sort((a, b) => b.avg - a.avg);

  const header = ["Rank", "Code", "Team", "College", "Track", "Judges", "Total (0-10)", ...CRITERIA.map((c) => c.label)];
  const lines = [header.map(cell).join(",")];
  rows.forEach((r, i) =>
    lines.push(
      [i + 1, r.t.code, r.t.name, r.t.college, r.t.track.name, r.n, r.avg.toFixed(2), ...r.means.map((m) => m.toFixed(2))]
        .map(cell)
        .join(","),
    ),
  );
  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="hackathon-results.csv"`,
    },
  });
}
