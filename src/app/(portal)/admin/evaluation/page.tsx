import type { Metadata } from "next";
import { requireModule } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/fields";
import { EvaluationTeamTable, type EvaluationTeam } from "@/components/evaluation/evaluation-team-table";

export const metadata: Metadata = { title: "Evaluation workspace" };
export const dynamic = "force-dynamic";

export default async function EvaluationWorkspacePage() {
  await requireModule("judging");
  const teams = await prisma.$queryRaw<EvaluationTeam[]>`
    SELECT
      t.id::text,
      t.team_code,
      t.team_name,
      t.institution,
      t.track_id,
      p.submission_status,
      p.updated_at,
      p.project_title,
      p.problem_statement_title,
      p.solution_summary,
      p.target_users,
      p.tech_stack,
      p.architecture,
      p.key_features,
      p.data_and_apis,
      p.ai_usage,
      p.innovation,
      p.scalability,
      p.limitations,
      p.testing_approach,
      p.team_contributions,
      p.prior_work_declaration,
      p.repository_url,
      p.demo_url,
      p.deployment_url,
      f.score::float8 AS first_round_score,
      f.max_score::int AS first_round_max_score,
      f.rationale AS first_round_rationale,
      s.score::float8 AS second_round_score,
      s.max_score::int AS second_round_max_score,
      s.rationale AS second_round_rationale,
      s.criteria AS second_round_criteria
      ,r.score::float8 AS third_round_score,
      r.max_score::int AS third_round_max_score,
      r.rationale AS third_round_rationale,
      fr.score::float8 AS final_round_score,
      fr.max_score::int AS final_round_max_score
    FROM public.teams t
    LEFT JOIN public.hackathon_project_profiles p ON p.team_id = t.id
    LEFT JOIN public.hackathon_round_scores f ON f.team_id = t.id AND f.round = 'FIRST_ROUND'
    LEFT JOIN public.hackathon_round_scores s ON s.team_id = t.id AND s.round = 'SECOND_ROUND'
    LEFT JOIN public.hackathon_round_scores r ON r.team_id = t.id AND r.round = 'THIRD_ROUND'
    LEFT JOIN public.hackathon_round_scores fr ON fr.team_id = t.id AND fr.round = 'FINAL_ROUND'
    WHERE t.event_slug = 'hackathon' AND t.registration_status <> 'CANCELLED'
    ORDER BY t.team_code ASC, t.team_name ASC
  `;
  const submitted = teams.filter((team) => team.submission_status === "SUBMITTED").length;
  const drafts = teams.filter((team) => team.submission_status === "DRAFT").length;
  const withoutProfile = teams.length - submitted - drafts;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Evaluation workspace"
        description="Participant project information is retained and visible here even when the team has only saved a draft."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Metric label="Hackathon teams" value={teams.length} />
        <Metric label="Submitted profiles" value={submitted} />
        <Metric label="Draft / not started" value={drafts + withoutProfile} />
      </div>

      {teams.length === 0 ? (
        <Card><CardContent className="p-10"><EmptyState title="No Hackathon teams" description="Confirmed Hackathon teams will appear here." /></CardContent></Card>
      ) : (
        <Card>
          <CardHeader><CardTitle>Team project information</CardTitle></CardHeader>
          <CardContent className="p-0">
            <EvaluationTeamTable teams={teams} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p></CardContent></Card>;
}
