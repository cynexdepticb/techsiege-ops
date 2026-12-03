import type { Metadata } from "next";
import Link from "next/link";
import { Building2, CircleParking, Users } from "lucide-react";
import { ClassroomAllocation } from "@/components/classrooms/classroom-allocation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/fields";
import { allocateClassrooms, type UnallocatedClassroomTeam } from "@/lib/classroom-allocation";
import { requireModule } from "@/lib/guards";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Classroom allocation" };
export const dynamic = "force-dynamic";

const CLASSROOM_CAPACITY = 23;
const ALLOCATION_EVENTS = {
  hackathon: "Hackathon",
  ctf: "CTF",
} as const;
type AllocationEvent = keyof typeof ALLOCATION_EVENTS;

type TeamRow = {
  id: string;
  team_code: string;
  team_name: string;
  institution: string;
  city: string;
  track_id: string;
  member_count: number;
  leader_name: string | null;
};

export default async function ClassroomAllocationPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  await requireModule("teams");
  const { event: requestedEvent } = await searchParams;
  const eventSlug: AllocationEvent = requestedEvent === "ctf" ? "ctf" : "hackathon";
  const eventName = ALLOCATION_EVENTS[eventSlug];

  const rows = await prisma.$queryRaw<TeamRow[]>`
    SELECT
      t.id,
      t.team_code,
      t.team_name,
      t.institution,
      t.city,
      t.track_id,
      COUNT(m.id)::int AS member_count,
      MAX(m.full_name) FILTER (WHERE m.is_lead) AS leader_name
    FROM public.teams t
    LEFT JOIN public.members m ON m.team_id = t.id
    WHERE
      t.event_slug = ${eventSlug}
      AND t.registration_status = 'CONFIRMED'
      AND t.payment_status = 'VERIFIED'
    GROUP BY t.id
    ORDER BY t.team_code ASC, t.team_name ASC
  `;

  const unallocatedTeams: UnallocatedClassroomTeam[] = rows.map((team) => ({
    id: team.id,
    teamCode: team.team_code,
    teamName: team.team_name,
    institution: team.institution,
    city: team.city,
    trackId: team.track_id,
    memberCount: team.member_count,
    leaderName: team.leader_name,
  }));
  const teams = allocateClassrooms(unallocatedTeams, CLASSROOM_CAPACITY);
  const roomCount = teams.reduce((highest, team) => Math.max(highest, team.roomNumber), 0);
  const openSpaces = roomCount * CLASSROOM_CAPACITY - teams.length;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="ops-page">
        <PageHeader
          title={`${eventName} classroom allocation`}
          description={`Confirmed, payment-verified ${eventName} teams are allocated with a maximum of ${CLASSROOM_CAPACITY} per classroom. Teams with the same normalized name are always placed in different classrooms.`}
          actions={<div className="flex gap-2" aria-label="Choose event">
            {(Object.entries(ALLOCATION_EVENTS) as [AllocationEvent, string][]).map(([slug, name]) => (
              <Button key={slug} asChild variant={eventSlug === slug ? "default" : "outline"} size="sm">
                <Link href={slug === "hackathon" ? "/admin/classrooms" : `/admin/classrooms?event=${slug}`} aria-current={eventSlug === slug ? "page" : undefined}>{name}</Link>
              </Button>
            ))}
          </div>}
        />

        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          <Metric icon={Users} label="Teams allocated" value={teams.length} />
          <Metric icon={Building2} label="Classrooms needed" value={roomCount} />
          <Metric icon={CircleParking} label="Open team spaces" value={openSpaces} />
        </div>

        {teams.length === 0 ? (
          <Card><CardContent className="p-10 text-center text-muted-foreground">No confirmed, payment-verified {eventName} teams are available for allocation.</CardContent></Card>
        ) : (
          <ClassroomAllocation teams={teams} capacity={CLASSROOM_CAPACITY} eventName={eventName} />
        )}
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-4 p-5">
        <div><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p></div>
        <Icon className="size-6 text-primary" aria-hidden />
      </CardContent>
    </Card>
  );
}
