"use client";

import { useMemo, useState } from "react";
import { Building2, Printer, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ClassroomTeam } from "@/lib/classroom-allocation";

const control = "h-9 border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function ClassroomAllocation({ teams, capacity, eventName }: { teams: ClassroomTeam[]; capacity: number; eventName: string }) {
  const [query, setQuery] = useState("");
  const [room, setRoom] = useState("all");
  const roomNumbers = useMemo(() => [...new Set(teams.map((team) => team.roomNumber))], [teams]);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const matches = teams.filter((team) => {
    if (room !== "all" && team.roomNumber !== Number(room)) return false;
    const searchable = [
      team.teamCode,
      team.teamName,
      team.institution,
      team.city,
      team.trackId,
      team.leaderName ?? "",
    ].join(" ").toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });

  const visibleRooms = roomNumbers.filter((roomNumber) =>
    matches.some((team) => team.roomNumber === roomNumber),
  );

  return (
    <>
      <Card className="mb-5 print:hidden">
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <label className="grid min-w-64 flex-1 gap-1 text-sm" htmlFor="classroom-search">
            Search allocation
            <span className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                id="classroom-search"
                type="search"
                className={`${control} w-full pl-9`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Team, ID, college, track or leader"
              />
            </span>
          </label>
          <label className="grid gap-1 text-sm" htmlFor="classroom-filter">
            Classroom
            <select id="classroom-filter" className={control} value={room} onChange={(event) => setRoom(event.target.value)}>
              <option value="all">All classrooms</option>
              {roomNumbers.map((roomNumber) => <option key={roomNumber} value={roomNumber}>Classroom {roomNumber}</option>)}
            </select>
          </label>
          <Button variant="ghost" disabled={!query && room === "all"} onClick={() => { setQuery(""); setRoom("all"); }}>
            Clear filters
          </Button>
          <Button variant="outline" onClick={() => window.print()}><Printer aria-hidden /> Print allocation</Button>
        </CardContent>
      </Card>

      <p className="mb-3 text-sm text-muted-foreground print:hidden" role="status" aria-live="polite">
        Showing {matches.length} of {teams.length} allocated teams
      </p>

      {visibleRooms.length === 0 ? (
        <Card><CardContent className="p-10 text-center text-muted-foreground">No teams match these filters.</CardContent></Card>
      ) : (
        <div className="space-y-6">
          {visibleRooms.map((roomNumber) => {
            const roomTeams = matches.filter((team) => team.roomNumber === roomNumber);
            const totalInRoom = teams.filter((team) => team.roomNumber === roomNumber).length;
            return (
              <Card key={roomNumber} className="break-inside-avoid overflow-hidden">
                <CardHeader className="border-b border-border bg-muted/25 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="ops-kicker">{eventName} arena</p>
                    <CardTitle className="mt-1 flex items-center gap-2"><Building2 className="size-5 text-primary" aria-hidden /> Classroom {roomNumber}</CardTitle>
                  </div>
                  <div className="mt-3 flex items-center gap-2 sm:mt-0">
                    <Badge variant="success"><Users aria-hidden /> {totalInRoom} teams</Badge>
                    <Badge variant="outline">{capacity - totalInRoom} spaces open</Badge>
                  </div>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-210 text-left text-sm">
                    <caption className="sr-only">Team allocation for Classroom {roomNumber}</caption>
                    <thead className="bg-muted/40">
                      <tr>
                        {[
                          ["Seat", "w-18"],
                          ["Team", ""],
                          ["College", ""],
                          ["Track", ""],
                          ["Members", ""],
                          ["Team leader", ""],
                        ].map(([heading, width]) => <th key={heading} scope="col" className={`px-4 py-3 ${width}`}>{heading}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {roomTeams.map((team) => (
                        <tr key={team.id} className="border-t border-border align-top">
                          <td className="px-4 py-3 font-mono text-primary">{String(team.seatNumber).padStart(2, "0")}</td>
                          <td className="px-4 py-3"><p className="font-semibold">{team.teamName}</p><p className="mt-0.5 font-mono text-xs text-muted-foreground">{team.teamCode}</p></td>
                          <td className="px-4 py-3"><p>{team.institution}</p>{team.city ? <p className="mt-0.5 text-xs text-muted-foreground">{team.city}</p> : null}</td>
                          <td className="px-4 py-3"><Badge variant="outline">{team.trackId || "Not selected"}</Badge></td>
                          <td className="px-4 py-3 tabular-nums">{team.memberCount}</td>
                          <td className="px-4 py-3">{team.leaderName ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
