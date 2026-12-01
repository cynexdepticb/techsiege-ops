import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/fields";
import { requireModule } from "@/lib/guards";
import {
  HACKATHON_PROBLEM_STATEMENTS,
  HACKATHON_TRACKS,
  statementsForTrack,
} from "@/lib/hackathon-problem-statements";
import { prisma } from "@/lib/prisma";
import { formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Problem statements" };
export const dynamic = "force-dynamic";

type SelectionRow = {
  problem_statement_id: string;
  submission_status: string;
  team_count: number;
};

type SelectionCount = {
  total: number;
  draft: number;
  submitted: number;
};

export default async function ProblemStatementsPage() {
  await requireModule("problemStatements");

  const rows = await prisma.$queryRaw<SelectionRow[]>`
    SELECT
      p.problem_statement_id,
      p.submission_status,
      COUNT(DISTINCT p.team_id)::int AS team_count
    FROM public.hackathon_project_profiles p
    INNER JOIN public.teams t ON t.id = p.team_id
    WHERE
      t.event_slug = 'hackathon'
      AND t.registration_status <> 'CANCELLED'
      AND p.problem_statement_id <> ''
    GROUP BY p.problem_statement_id, p.submission_status
  `;

  const selections = new Map<string, SelectionCount>();
  for (const row of rows) {
    const count = selections.get(row.problem_statement_id) ?? {
      total: 0,
      draft: 0,
      submitted: 0,
    };
    count.total += row.team_count;
    if (row.submission_status === "SUBMITTED") count.submitted += row.team_count;
    else count.draft += row.team_count;
    selections.set(row.problem_statement_id, count);
  }

  const teamsWithSelections = [...selections.values()].reduce((sum, count) => sum + count.total, 0);
  const submittedProjects = [...selections.values()].reduce(
    (sum, count) => sum + count.submitted,
    0,
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Hackathon problem statements"
        description="The complete challenge catalogue, evaluation guidance, and live team selections."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryMetric label="Problem statements" value={HACKATHON_PROBLEM_STATEMENTS.length} />
        <SummaryMetric label="Tracks" value={HACKATHON_TRACKS.length} />
        <SummaryMetric label="Teams with a selection" value={teamsWithSelections} />
        <SummaryMetric label="Projects submitted" value={submittedProjects} />
      </div>

      <div className="space-y-8">
        {HACKATHON_TRACKS.map((track, trackIndex) => {
          const statements = statementsForTrack(track.id);
          const trackSelections = statements.reduce(
            (sum, statement) => sum + (selections.get(statement.id)?.total ?? 0),
            0,
          );

          return (
            <section key={track.id} aria-labelledby={`track-${track.id}`}>
              <div
                className="mb-3 border-l-4 bg-card px-4 py-3 sm:flex sm:items-center sm:justify-between"
                style={{ borderColor: track.accent }}
              >
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Track {String(trackIndex + 1).padStart(2, "0")}
                  </p>
                  <h2 id={`track-${track.id}`} className="mt-1 text-xl font-semibold tracking-tight">
                    {track.name}
                  </h2>
                </div>
                <div className="mt-2 flex gap-2 sm:mt-0">
                  <Badge variant="outline">{statements.length} statements</Badge>
                  <Badge variant={trackSelections > 0 ? "success" : "muted"}>
                    {formatNumber(trackSelections)} selected
                  </Badge>
                </div>
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                {statements.map((statement, statementIndex) => {
                  const count = selections.get(statement.id) ?? {
                    total: 0,
                    draft: 0,
                    submitted: 0,
                  };

                  return (
                    <Card key={statement.id} className="overflow-hidden">
                      <div className="h-0.5" style={{ backgroundColor: track.accent }} />
                      <CardContent className="space-y-5 p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="font-mono text-xs text-muted-foreground">
                              {String(statementIndex + 1).padStart(2, "0")} · {statement.id}
                            </p>
                            <h3 className="mt-2 text-lg font-semibold leading-snug">
                              {statement.title}
                            </h3>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <Badge variant={count.total > 0 ? "success" : "muted"}>
                              {formatNumber(count.total)} selected
                            </Badge>
                            {count.total > 0 ? (
                              <span className="text-xs tabular-nums text-muted-foreground">
                                {formatNumber(count.submitted)} submitted · {formatNumber(count.draft)} draft
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <p className="text-sm leading-6 text-muted-foreground">{statement.brief}</p>

                        <DetailBlock label="Expected outcome">
                          <p>{statement.expectedOutcome}</p>
                        </DetailBlock>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <DetailBlock label="Design considerations">
                            <BulletList items={statement.considerations} />
                          </DetailBlock>
                          <DetailBlock label="Judging focus">
                            <BulletList items={statement.evaluationFocus} />
                          </DetailBlock>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function SummaryMetric({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{formatNumber(value)}</p>
      </CardContent>
    </Card>
  );
}

function DetailBlock({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="rounded-md border border-border/70 bg-muted/30 p-3 text-sm leading-6">
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-foreground">
        {label}
      </h4>
      <div className="text-muted-foreground">{children}</div>
    </div>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="list-outside list-disc space-y-1 pl-4">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
