import { normalizeTeamName } from "@/lib/normalize-team-name";

export type UnallocatedClassroomTeam = {
  id: string;
  teamCode: string;
  teamName: string;
  institution: string;
  city: string;
  trackId: string;
  memberCount: number;
  leaderName: string | null;
};

export type ClassroomTeam = UnallocatedClassroomTeam & {
  roomNumber: number;
  seatNumber: number;
};

/**
 * Balances teams across the minimum number of rooms needed for capacity, unless
 * an identical-name group requires more rooms. Each normalized name appears at
 * most once in a room.
 */
export function allocateClassrooms(teams: UnallocatedClassroomTeam[], capacity: number): ClassroomTeam[] {
  if (!Number.isInteger(capacity) || capacity < 1) throw new Error("Classroom capacity must be a positive integer.");

  const groups = new Map<string, UnallocatedClassroomTeam[]>();
  for (const team of teams) {
    const key = normalizeTeamName(team.teamName) || team.id;
    const group = groups.get(key) ?? [];
    group.push(team);
    groups.set(key, group);
  }

  const orderedGroups = [...groups.entries()].sort(([nameA, teamsA], [nameB, teamsB]) =>
    teamsB.length - teamsA.length || nameA.localeCompare(nameB),
  );
  const largestDuplicateGroup = Math.max(0, ...orderedGroups.map(([, group]) => group.length));
  const roomCount = Math.max(Math.ceil(teams.length / capacity), largestDuplicateGroup);
  const rooms: UnallocatedClassroomTeam[][] = Array.from({ length: roomCount }, () => []);

  for (const [, group] of orderedGroups) {
    const availableRooms = rooms
      .map((roomTeams, index) => ({ index, size: roomTeams.length }))
      .sort((a, b) => a.size - b.size || a.index - b.index)
      .slice(0, group.length);

    const orderedTeams = [...group].sort((a, b) =>
      a.teamCode.localeCompare(b.teamCode) || a.id.localeCompare(b.id),
    );
    orderedTeams.forEach((team, index) => rooms[availableRooms[index]!.index]!.push(team));
  }

  return rooms.flatMap((room, roomIndex) =>
    room
      .sort((a, b) => a.teamCode.localeCompare(b.teamCode) || a.teamName.localeCompare(b.teamName))
      .map((team, seatIndex) => ({ ...team, roomNumber: roomIndex + 1, seatNumber: seatIndex + 1 })),
  );
}
