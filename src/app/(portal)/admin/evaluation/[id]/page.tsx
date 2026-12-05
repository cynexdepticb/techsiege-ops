import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/fields";
import { ArrowLeft, ExternalLink } from "lucide-react";

export const metadata: Metadata = { title: "Team evaluation information" };
export const dynamic = "force-dynamic";

type EvaluationTeam = {
  id: string;
  team_code: string;
  team_name: string;
  institution: string;
  city: string;
  track_id: string;
  submission_status: string | null;
  updated_at: Date | null;
  problem_statement_title: string | null;
  project_title: string | null;
  solution_summary: string | null;
  target_users: string | null;
  tech_stack: string[] | null;
  architecture: string | null;
  key_features: string | null;
  data_and_apis: string | null;
  ai_usage: string | null;
  repository_url: string | null;
  demo_url: string | null;
  deployment_url: string | null;
  innovation: string | null;
  scalability: string | null;
  limitations: string | null;
  testing_approach: string | null;
  team_contributions: string | null;
  prior_work_declaration: string | null;
  first_round_score: number | null;
  first_round_max_score: number | null;
  first_round_rationale: string | null;
  second_round_score: number | null;
  second_round_max_score: number | null;
  second_round_rationale: string | null;
  third_round_score: number | null;
  third_round_max_score: number | null;
  third_round_rationale: string | null;
  final_round_score: number | null;
  final_round_max_score: number | null;
};

export default async function EvaluationTeamPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("judging");
  const { id } = await params;
  const rows = await prisma.$queryRaw<EvaluationTeam[]>`
    SELECT t.id::text, t.team_code, t.team_name, t.institution, t.city, t.track_id,
      p.submission_status, p.updated_at, p.problem_statement_title, p.project_title,
      p.solution_summary, p.target_users, p.tech_stack, p.architecture, p.key_features,
      p.data_and_apis, p.ai_usage, p.repository_url, p.demo_url, p.deployment_url,
      p.innovation, p.scalability, p.limitations, p.testing_approach,
      p.team_contributions, p.prior_work_declaration,
      f.score::float8 AS first_round_score, f.max_score::int AS first_round_max_score,
      f.rationale AS first_round_rationale,
      s.score::float8 AS second_round_score, s.max_score::int AS second_round_max_score,
      s.rationale AS second_round_rationale,
      r.score::float8 AS third_round_score, r.max_score::int AS third_round_max_score,
      r.rationale AS third_round_rationale,
      fr.score::float8 AS final_round_score, fr.max_score::int AS final_round_max_score
    FROM public.teams t
    LEFT JOIN public.hackathon_project_profiles p ON p.team_id = t.id
    LEFT JOIN public.hackathon_round_scores f ON f.team_id = t.id AND f.round = 'FIRST_ROUND'
    LEFT JOIN public.hackathon_round_scores s ON s.team_id = t.id AND s.round = 'SECOND_ROUND'
    LEFT JOIN public.hackathon_round_scores r ON r.team_id = t.id AND r.round = 'THIRD_ROUND'
    LEFT JOIN public.hackathon_round_scores fr ON fr.team_id = t.id AND fr.round = 'FINAL_ROUND'
    WHERE t.id = ${id}::uuid AND t.event_slug = 'hackathon' AND t.registration_status <> 'CANCELLED'
    LIMIT 1
  `;
  const team = rows[0];
  if (!team) notFound();
  const status = team.submission_status ?? "NOT_STARTED";

  return <div className="p-4 sm:p-6 lg:p-8">
    <Link href="/admin/evaluation" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Evaluation workspace</Link>
    <PageHeader title={team.team_name} description={`${team.team_code} · ${team.institution} · ${team.track_id}`} actions={<Badge variant={status === "SUBMITTED" ? "success" : status === "DRAFT" ? "warning" : "muted"}>{status === "NOT_STARTED" ? "No profile yet" : status}</Badge>} />

    <div className="grid gap-4 xl:grid-cols-3">
      <div className="space-y-4 xl:col-span-2">
        <InfoCard title="Problem statement"><Detail label="Selected statement" value={team.problem_statement_title} /><Detail label="Project title" value={team.project_title} /><Detail label="Solution summary" value={team.solution_summary} /><Detail label="Target users" value={team.target_users} /></InfoCard>
        <InfoCard title="Technical approach"><Detail label="Technology stack" value={Array.isArray(team.tech_stack) ? team.tech_stack.join(", ") : null} /><Detail label="Architecture and data flow" value={team.architecture} /><Detail label="Key features" value={team.key_features} /><Detail label="Datasets and APIs" value={team.data_and_apis} /><Detail label="AI or model usage" value={team.ai_usage} /></InfoCard>
        <InfoCard title="Evaluation evidence"><Detail label="Innovation" value={team.innovation} /><Detail label="Scalability" value={team.scalability} /><Detail label="Known limitations" value={team.limitations} /><Detail label="Testing and validation" value={team.testing_approach} /><Detail label="Team contributions" value={team.team_contributions} /><Detail label="Originality and prior work" value={team.prior_work_declaration} /></InfoCard>
      </div>
      <div className="space-y-4">
        <Card><CardHeader><CardTitle>Evaluation sheet</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div className="flex items-center justify-between gap-3"><span>First round · Manual</span><span className="font-mono font-semibold">{team.first_round_score !== null ? `${team.first_round_score} / ${team.first_round_max_score ?? 10}` : "— / 10"}</span></div>{team.first_round_rationale && <p className="rounded-md border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">{team.first_round_rationale}</p>}<div className="flex items-center justify-between gap-3"><span>Second round · Solution</span><span className="font-mono font-semibold">{team.second_round_score !== null ? `${team.second_round_score} / ${team.second_round_max_score ?? 25}` : `— / 25`}</span></div>{team.second_round_rationale && <p className="rounded-md border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">{team.second_round_rationale}</p>}<div className="flex items-center justify-between gap-3"><span>Third round · Technical approach</span><span className="font-mono font-semibold">{team.third_round_score !== null ? `${team.third_round_score} / ${team.third_round_max_score ?? 25}` : `— / 25`}</span></div>{team.third_round_rationale && <p className="rounded-md border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">{team.third_round_rationale}</p>}<div className="flex items-center justify-between gap-3"><span>Final round</span><span className="font-mono font-semibold">{team.final_round_score !== null ? `${team.final_round_score} / ${team.final_round_max_score ?? 40}` : "— / 40"}</span></div><div className="border-t pt-3 text-base font-semibold">Total <span className="float-right">{(team.first_round_score ?? 0) + (team.second_round_score ?? 0) + (team.third_round_score ?? 0) + (team.final_round_score ?? 0)} / 100</span></div></CardContent></Card>
        <InfoCard title="Links"><LinkValue label="Repository" value={team.repository_url} /><LinkValue label="Demo" value={team.demo_url} /><LinkValue label="Deployment" value={team.deployment_url} /></InfoCard>
        <Card><CardContent className="p-4 text-xs text-muted-foreground">Draft information is retained and shown here. Last saved: {team.updated_at ? team.updated_at.toISOString() : "not started"}.</CardContent></Card>
      </div>
    </div>
  </div>;
}

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) { return <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="space-y-4">{children}</CardContent></Card>; }
function Detail({ label, value }: { label: string; value: string | null | undefined }) { return <div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 whitespace-pre-wrap text-sm">{value?.trim() || "Not provided"}</p></div>; }
function LinkValue({ label, value }: { label: string; value: string | null | undefined }) { return <div className="flex items-center justify-between gap-3 text-sm"><span className="text-muted-foreground">{label}</span>{value ? <a className="inline-flex max-w-[12rem] items-center gap-1 truncate text-primary hover:underline" href={value} target="_blank" rel="noreferrer">Open <ExternalLink className="size-3" /></a> : <span>Not provided</span>}</div>; }
