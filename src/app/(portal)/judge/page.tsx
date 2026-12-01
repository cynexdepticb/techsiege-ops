import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireActor, requirePanelMember } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/shell/portal-shell";
import { ScoreCard } from "@/components/judge/score-card";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader, EmptyState } from "@/components/ui/fields";
import { formatNumber, relativeTime } from "@/lib/utils";
import { getPortalFor } from "@/lib/portals";
import { RubricGuide } from "@/components/judge/rubric-guide";
import { readCriteria } from "@/lib/scoring";
import { isJudgingLocked, judgeTrackIds } from "@/lib/judging";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CheckCheck, Search, ClipboardList, Hourglass } from "lucide-react";

export const metadata: Metadata = { title: "My teams" };
export const dynamic = "force-dynamic";

/**
 * Judge portal. Judges never get a browsable list of teams: they look a team up
 * by its code. The lookup is always constrained to the judge's assigned tracks
 * inside the query, so a code from another track simply finds nothing.
 */
export default async function JudgePortalPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const actor = await requireActor();
  if (actor.role !== "JUDGE") redirect(getPortalFor(actor.role) ?? "/admin");
  const member = await requirePanelMember(actor);

  const sp = await searchParams;
  const rawQ = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  // The "TSG-" prefix is fixed in the UI, but tolerate a judge pasting the full
  // code. Strip it so the lookup is always against the part after the prefix.
  const q = (rawQ ?? "").trim().replace(/^tsg-?/i, "").slice(0, 12);

  const locked = await isJudgingLocked();
  const trackIds = await judgeTrackIds(member.id);
  const inScope = { trackId: { in: trackIds }, status: { not: "DISQUALIFIED" as const } };

  const [assignedCount, scoredCount, assignedTracks, found] = await Promise.all([
    trackIds.length ? prisma.team.count({ where: inScope }) : 0,
    trackIds.length
      ? prisma.team.count({ where: { ...inScope, scores: { some: { judgeId: member.id } } } })
      : 0,
    trackIds.length
      ? prisma.track.findMany({ where: { id: { in: trackIds } }, select: { name: true } })
      : [],
    trackIds.length && q.length >= 2
      ? prisma.team.findMany({
          where: { ...inScope, code: { startsWith: `TSG-${q}`, mode: "insensitive" } },
          orderBy: { code: "asc" },
          take: 10,
          select: {
            id: true,
            name: true,
            code: true,
            college: true,
            status: true,
            track: { select: { name: true } },
            submission: { select: { id: true, summary: true, screeningStatus: true } },
            scores: {
              where: { judgeId: member.id },
              select: {
                id: true,
                totalWeightedScore: true,
                updatedAt: true,
                comments: true,
                criteria: true,
              },
            },
          },
        })
      : [],
  ]);

  const teams = found;
  const scored = scoredCount;
  const pending = assignedCount - scoredCount;

  return (
    <PortalShell
      name={member.name}
      email={member.email}
      roleLabel="Judge"
    >
      <div className="px-4 py-5 sm:p-6 lg:p-8">
        <PageHeader
          title="My teams"
          description={`Teams in your assigned tracks${assignedTracks.length ? `: ${assignedTracks.map((t) => t.name).join(", ")}` : ""}. A submitted score is final — contact an admin to change it.`}
        />

        {locked ? (
          <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            Judging is closed — results have been finalised. Scores are read-only.
          </p>
        ) : null}

        <dl className="mb-4 grid grid-cols-3 gap-2 sm:gap-4">
          {[
            { label: "In your tracks", value: assignedCount, tone: "" },
            { label: "Scored", value: scored, tone: pending === 0 && assignedCount > 0 ? "text-success" : "" },
            { label: "Remaining", value: pending, tone: pending > 0 ? "text-warning" : "" },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border bg-card p-3 sm:p-5">
              <dt className="text-[10px] font-medium uppercase leading-tight tracking-wide text-muted-foreground sm:text-xs">
                {s.label}
              </dt>
              <dd className={`mt-1 text-2xl font-semibold tabular-nums sm:text-3xl ${s.tone}`}>
                {formatNumber(s.value)}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mb-4">
          <RubricGuide />
        </div>

        {trackIds.length === 0 ? (
          <EmptyState
            title="No tracks assigned yet"
            description="An admin will assign you to one or more tracks before the event."
          />
        ) : (
          <>
            <form method="get" role="search" className="mb-4 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="team-code" className="sr-only">
                Team code (after TSG-)
              </label>
              <div className="flex h-11 w-full items-center rounded-md border border-input bg-background text-base focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 sm:h-9 sm:max-w-sm sm:text-sm">
                <span className="select-none pl-3 pr-1 font-mono text-muted-foreground">TSG-</span>
                <input
                  id="team-code"
                  name="q"
                  defaultValue={q}
                  placeholder="QPE4"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={12}
                  className="h-full min-w-0 flex-1 bg-transparent pr-3 font-mono uppercase outline-none placeholder:text-muted-foreground"
                />
              </div>
              <Button type="submit" className="h-11 sm:h-9">
                <Search className="size-4" /> Find team
              </Button>
              {q ? (
                <Link
                  href="/judge"
                  className="inline-flex h-9 items-center px-2 text-sm text-muted-foreground hover:underline"
                >
                  Clear
                </Link>
              ) : null}
            </form>

            {q.length < 2 ? (
              <EmptyState
                title="Search for a team"
                description="Enter the characters after TSG- to open that team and score it."
              />
            ) : teams.length === 0 ? (
              <EmptyState
                title={`No team found for TSG-${q.toUpperCase()}`}
                description="Check the code. You can only open teams in your assigned tracks."
              />
            ) : (
          <div className="space-y-3">
            {teams.map((t) => (
              <Card key={t.id}>
                <CardContent className="p-4">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-medium">{t.name}</h3>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{t.code}</span> · {t.track.name} · {t.college}
                      </p>
                    </div>
                    {t.scores.length > 0 ? (
                      <Badge variant="success">
                        <CheckCheck className="size-3" />
                        Scored {t.scores[0].totalWeightedScore.toFixed(2)} ·{" "}
                        {relativeTime(t.scores[0].updatedAt)}
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <Hourglass className="size-3" /> Not scored
                      </Badge>
                    )}
                  </div>

                  {t.submission?.summary ? (
                    <p className="mb-3 text-sm text-muted-foreground">{t.submission.summary}</p>
                  ) : null}

                  {/* Native disclosure: no client state, so the list stays
                      collapsed until asked and still works without JS. Open by
                      default only when there is nothing to fill in. */}
                  <details open={t.scores.length === 0 && !locked}>
                    <summary className="cursor-pointer list-none text-sm font-medium text-primary hover:underline">
                      {t.scores.length === 0 ? "Score this team" : "View submitted score"}
                    </summary>
                    <div className="mt-3">
                      <ScoreCard
                        locked={locked}
                        teamId={t.id}
                        teamName={t.name}
                        existing={
                          t.scores[0]
                            ? {
                                id: t.scores[0].id,
                                total: t.scores[0].totalWeightedScore,
                                comments: t.scores[0].comments,
                                values: readCriteria(t.scores[0].criteria),
                              }
                            : null
                        }
                      />
                    </div>
                  </details>
                </CardContent>
              </Card>
            ))}
          </div>
            )}
          </>
        )}

        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ClipboardList className="size-3.5" />
          You can only open teams in your assigned tracks, by team code. Contact an admin to change your tracks or a submitted score.
        </p>
      </div>
    </PortalShell>
  );
}
