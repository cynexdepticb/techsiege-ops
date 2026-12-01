"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, LockOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ScoreCard, type ExistingScore } from "@/components/judge/score-card";

export function LockToggle({ locked }: { locked: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function set(next: boolean) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/judging/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locked: next }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Could not update judging.");
      toast.success(next ? "Judging finalised" : "Judging reopened");
      setConfirming(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update judging.");
    } finally {
      setBusy(false);
    }
  }

  if (locked) {
    return (
      <Button variant="outline" size="sm" disabled={busy} onClick={() => set(false)}>
        <LockOpen className="size-4" /> Reopen judging
      </Button>
    );
  }
  if (!confirming) {
    return (
      <Button size="sm" onClick={() => setConfirming(true)}>
        <Lock className="size-4" /> Finalise results
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <span>Judges will no longer be able to edit scores.</span>
      <Button size="sm" disabled={busy} onClick={() => set(true)}>
        Confirm
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
        Cancel
      </Button>
    </div>
  );
}

type Opt = { id: string; name: string };
export type OverrideScore = ExistingScore & { judgeId: string; teamId: string };

/** Admin override: pick a judge and team, then enter or correct their score. */
export function OverrideForm({
  judges,
  teams,
  scores,
}: {
  judges: Opt[];
  teams: Opt[];
  scores: OverrideScore[];
}) {
  const [judgeId, setJudgeId] = useState("");
  const [teamId, setTeamId] = useState("");
  const existing = scores.find((s) => s.judgeId === judgeId && s.teamId === teamId) ?? null;
  const team = teams.find((t) => t.id === teamId);
  const field =
    "h-9 w-full rounded-md border bg-background px-2 text-sm";

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ov-judge" className="text-xs">Judge</Label>
          <select id="ov-judge" className={field} value={judgeId} onChange={(e) => setJudgeId(e.target.value)}>
            <option value="">Select judge…</option>
            {judges.map((j) => (
              <option key={j.id} value={j.id}>{j.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ov-team" className="text-xs">Team</Label>
          <select id="ov-team" className={field} value={teamId} onChange={(e) => setTeamId(e.target.value)}>
            <option value="">Select team…</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      </div>
      {judgeId && teamId && team ? (
        <ScoreCard
          key={`${judgeId}:${teamId}:${existing?.id ?? "new"}`}
          teamId={teamId}
          teamName={team.name}
          existing={existing}
          judgeId={judgeId}
        />
      ) : null}
    </div>
  );
}
