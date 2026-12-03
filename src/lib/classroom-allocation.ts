import { createHash } from "node:crypto";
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

/** Stable pseudo-random rank: allocations look mixed but do not change when an
 * organiser refreshes the page or exports the same roster again. */
function randomRank(value: string): number {
  return createHash("sha256")
    .update(`techsiege-classrooms-v1:${value}`)
    .digest()
    .readUInt32BE(0);
}

/**
 * Fills rooms in order up to capacity instead of balancing teams evenly across
 * every room. Team and seat order is pseudo-random but stable. An identical
 * normalized team name still appears at most once in a room, so that rule may
 * leave an earlier room with an open seat.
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
    teamsB.length - teamsA.length ||
    randomRank(`group:${nameA}`) - randomRank(`group:${nameB}`) ||
    nameA.localeCompare(nameB),
  );
  const largestDuplicateGroup = Math.max(0, ...orderedGroups.map(([, group]) => group.length));
  const roomCount = Math.max(Math.ceil(teams.length / capacity), largestDuplicateGroup);
  const rooms: UnallocatedClassroomTeam[][] = Array.from({ length: roomCount }, () => []);
  const roomNames: Set<string>[] = Array.from({ length: roomCount }, () => new Set());

  for (const [name, group] of orderedGroups) {
    const orderedTeams = [...group].sort((a, b) =>
      randomRank(`team:${a.id}`) - randomRank(`team:${b.id}`) || a.id.localeCompare(b.id),
    );
    for (const team of orderedTeams) {
      let roomIndex = rooms.findIndex(
        (room, index) => room.length < capacity && !roomNames[index]!.has(name),
      );
      if (roomIndex === -1) {
        roomIndex = rooms.length;
        rooms.push([]);
        roomNames.push(new Set());
      }
      rooms[roomIndex]!.push(team);
      roomNames[roomIndex]!.add(name);
    }
  }

  return rooms.flatMap((room, roomIndex) =>
    room
      .sort((a, b) =>
        randomRank(`seat:${roomIndex}:${a.id}`) - randomRank(`seat:${roomIndex}:${b.id}`) ||
        a.id.localeCompare(b.id),
      )
      .map((team, seatIndex) => ({ ...team, roomNumber: roomIndex + 1, seatNumber: seatIndex + 1 })),
  );
}
