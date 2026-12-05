"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";

export type EvaluationTeam = {
  id: string;
  team_code: string;
  team_name: string;
  institution: string;
  track_id: string;
  submission_status: string | null;
  updated_at: Date | string | null;
  project_title: string | null;
  problem_statement_title: string | null;
  solution_summary: string | null;
  target_users: string | null;
  tech_stack: unknown;
  architecture: string | null;
  key_features: string | null;
  data_and_apis: string | null;
  ai_usage: string | null;
  innovation: string | null;
  scalability: string | null;
  limitations: string | null;
  testing_approach: string | null;
  team_contributions: string | null;
  prior_work_declaration: string | null;
  repository_url: string | null;
  demo_url: string | null;
  deployment_url: string | null;
  first_round_score: number | null;
  first_round_max_score: number | null;
  first_round_rationale: string | null;
  second_round_score: number | null;
  second_round_max_score: number | null;
  second_round_rationale: string | null;
  second_round_criteria: unknown;
  third_round_score: number | null;
  third_round_max_score: number | null;
  third_round_rationale: string | null;
  final_round_score: number | null;
  final_round_max_score: number | null;
};

export function EvaluationTeamTable({ teams }: { teams: EvaluationTeam[] }) {
  const [rows, setRows] = useState(teams);
  const [selected, setSelected] = useState<EvaluationTeam | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "TOP" | "NEEDS_ROUND_1" | "SUBMITTED" | "NO_PROFILE">("ALL");

  const visibleTeams = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = rows.filter((team) => {
      const status = team.submission_status ?? "NOT_STARTED";
      const total = scoreTotal(team);
      const searchable = `${team.team_name} ${team.team_code} ${team.institution} ${team.track_id} ${team.project_title ?? ""}`.toLowerCase();
      if (query && !searchable.includes(query)) return false;
      if (filter === "TOP") return total > 0;
      if (filter === "NEEDS_ROUND_1") return team.first_round_score === null;
      if (filter === "SUBMITTED") return status === "SUBMITTED";
      if (filter === "NO_PROFILE") return status === "NOT_STARTED";
      return true;
    });
    if (filter === "TOP") {
      return [...matches].sort((a, b) => scoreTotal(b) - scoreTotal(a)).slice(0, 10);
    }
    return matches;
  }, [filter, rows, search]);

  function updateFirstRound(teamId: string, score: number, rationale: string) {
    setRows((current) => current.map((team) => team.id === teamId ? { ...team, first_round_score: score, first_round_max_score: 10, first_round_rationale: rationale } : team));
  }

  function updateFinalRound(teamId: string, score: number | null) {
    setRows((current) => current.map((team) => team.id === teamId ? { ...team, final_round_score: score, final_round_max_score: score === null ? null : 40 } : team));
  }

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  return (
    <>
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
        <input value={search} onChange={(event) => setSearch(event.target.value)} className="h-9 w-full rounded-md border bg-background px-3 text-sm sm:max-w-sm" placeholder="Search team, code, college or track" aria-label="Search teams" />
        <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="h-9 rounded-md border bg-background px-3 text-sm" aria-label="Filter teams">
          <option value="ALL">All teams</option>
          <option value="TOP">Top 10 by available score</option>
          <option value="NEEDS_ROUND_1">Round 1 score missing</option>
          <option value="SUBMITTED">Submitted profiles</option>
          <option value="NO_PROFILE">No profile started</option>
        </select>
      </div>
      <p className="px-4 py-2 text-xs text-muted-foreground">Showing {visibleTeams.length} of {rows.length} teams</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[58rem] text-sm">
          <thead><tr className="border-b text-left text-muted-foreground">
            <th className="px-5 py-3 font-medium">Team</th>
            <th className="px-3 py-3 font-medium">Track</th>
            <th className="px-3 py-3 font-medium">Project</th>
            <th className="px-3 py-3 font-medium">Profile status</th>
            <th className="px-3 py-3 font-medium">Round 1</th>
            <th className="px-3 py-3 font-medium">Round 2</th>
            <th className="px-3 py-3 font-medium">Round 3</th>
            <th className="px-5 py-3 text-right font-medium">Open</th>
            <th className="px-3 py-3 font-medium">Final (40)</th>
          </tr></thead>
          <tbody>
            {visibleTeams.map((team) => {
              const status = team.submission_status ?? "NOT_STARTED";
              return <tr key={team.id} className="border-b last:border-0">
                <td className="px-5 py-3">
                  <button type="button" onClick={() => setSelected(team)} className="text-left font-medium hover:underline">
                    {team.team_name}
                  </button>
                  <div className="font-mono text-xs text-muted-foreground">{team.team_code}</div>
                </td>
                <td className="px-3 py-3 text-muted-foreground">{team.track_id}</td>
                <td className="max-w-[20rem] px-3 py-3"><div className="truncate">{team.project_title || team.problem_statement_title || "—"}</div><div className="truncate text-xs text-muted-foreground">{team.solution_summary || "No project information saved yet."}</div></td>
                <td className="px-3 py-3"><Badge variant={status === "SUBMITTED" ? "success" : status === "DRAFT" ? "warning" : "muted"}>{status === "NOT_STARTED" ? "Not started" : status}</Badge></td>
                <td className="px-3 py-3 font-mono tabular-nums">{team.first_round_score !== null ? `${team.first_round_score}/${team.first_round_max_score ?? 10}` : "—"}</td>
                <td className="px-3 py-3 font-mono tabular-nums">{team.second_round_score !== null ? `${team.second_round_score}/${team.second_round_max_score ?? 25}` : "—"}</td>
                <td className="px-3 py-3 font-mono tabular-nums">{team.third_round_score !== null ? `${team.third_round_score}/${team.third_round_max_score ?? 25}` : "—"}</td>
                <td className="px-5 py-3 text-right"><button type="button" onClick={() => setSelected(team)} className="text-sm text-primary hover:underline">View team</button></td>
                <td className="px-3 py-3"><FinalScoreCell team={team} onSaved={(score) => updateFinalRound(team.id, score)} /></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>

      {selected && <TeamInfoDialog team={selected} onClose={() => setSelected(null)} onSaved={(score, rationale) => updateFirstRound(selected.id, score, rationale)} />}
    </>
  );
}

function TeamInfoDialog({ team, onClose, onSaved }: { team: EvaluationTeam; onClose: () => void; onSaved: (score: number, rationale: string) => void }) {
  const [roundOneScore, setRoundOneScore] = useState(team.first_round_score === null ? "" : String(team.first_round_score));
  const [roundOneRationale, setRoundOneRationale] = useState(team.first_round_rationale ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const status = team.submission_status ?? "NOT_STARTED";
  const techStack = Array.isArray(team.tech_stack) ? team.tech_stack.join(", ") : team.tech_stack;
  const details = [
    ["Selected problem statement", team.problem_statement_title],
    ["Project title", team.project_title],
    ["Solution summary", team.solution_summary],
    ["Target users", team.target_users],
    ["Technology stack", techStack],
    ["Architecture", team.architecture],
    ["Key features", team.key_features],
    ["Data and APIs", team.data_and_apis],
    ["AI usage", team.ai_usage],
    ["Innovation", team.innovation],
    ["Scalability", team.scalability],
    ["Limitations", team.limitations],
    ["Testing approach", team.testing_approach],
    ["Team contributions", team.team_contributions],
    ["Prior work declaration", team.prior_work_declaration],
  ] as const;

  return <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="team-info-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="absolute inset-0 bg-black/60" aria-hidden="true" />
    <div className="relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border bg-background shadow-2xl">
      <div className="flex items-start justify-between gap-4 border-b p-5">
        <div>
          <p className="font-mono text-xs text-muted-foreground">{team.team_code} · {team.institution}</p>
          <h2 id="team-info-title" className="mt-1 text-xl font-semibold">{team.team_name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{team.track_id}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-xl text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close team information">×</button>
      </div>
      <div className="overflow-y-auto p-5">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Badge variant={status === "SUBMITTED" ? "success" : status === "DRAFT" ? "warning" : "muted"}>{status === "NOT_STARTED" ? "Not started" : status}</Badge>
          {team.updated_at && <span className="text-xs text-muted-foreground">Last saved: {new Date(team.updated_at).toLocaleString("en-IN")}</span>}
        </div>
        {details.some(([, value]) => value) ? <div className="grid gap-4 sm:grid-cols-2">
          {details.map(([label, value]) => value ? <section key={label} className="rounded-md border p-3 sm:col-span-1">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{String(value)}</p>
          </section> : null)}
        </div> : <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">No project information saved yet.</p>}
        {(team.repository_url || team.demo_url || team.deployment_url) && <div className="mt-5 flex flex-wrap gap-4 text-sm">
          {team.repository_url && <a className="text-primary hover:underline" href={team.repository_url} target="_blank" rel="noreferrer">Repository</a>}
          {team.demo_url && <a className="text-primary hover:underline" href={team.demo_url} target="_blank" rel="noreferrer">Demo</a>}
          {team.deployment_url && <a className="text-primary hover:underline" href={team.deployment_url} target="_blank" rel="noreferrer">Deployment</a>}
        </div>}
        {team.second_round_score !== null && <section className="mt-5 rounded-md border border-primary/30 bg-primary/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Second-round AI evaluation</h3>
            <span className="font-mono text-lg font-semibold">{team.second_round_score}/{team.second_round_max_score ?? 25}</span>
          </div>
          {team.second_round_rationale && <p className="mt-2 text-sm leading-6 text-muted-foreground">{team.second_round_rationale}</p>}
        </section>}
        {team.third_round_score !== null && <section className="mt-5 rounded-md border border-primary/30 bg-primary/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Third-round technical evaluation</h3>
            <span className="font-mono text-lg font-semibold">{team.third_round_score}/{team.third_round_max_score ?? 25}</span>
          </div>
          {team.third_round_rationale && <p className="mt-2 text-sm leading-6 text-muted-foreground">{team.third_round_rationale}</p>}
        </section>}
        <section className="mt-5 rounded-md border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">First-round manual score</h3>
            <span className="font-mono text-lg font-semibold">{team.first_round_score !== null ? `${team.first_round_score}/10` : "—/10"}</span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[8rem_1fr]">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Score / 10<input className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" type="number" min="0" max="10" step="0.1" value={roundOneScore} onChange={(event) => setRoundOneScore(event.target.value)} /></label>
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Evaluator note<textarea className="mt-1 min-h-20 w-full rounded-md border bg-background p-2 text-sm" maxLength={2000} value={roundOneRationale} onChange={(event) => setRoundOneRationale(event.target.value)} placeholder="Optional note for the first-round mark" /></label>
          </div>
          {saveError && <p className="mt-2 text-sm text-destructive">{saveError}</p>}
          {saveMessage && <p className="mt-2 text-sm text-success">{saveMessage}</p>}
          <button type="button" disabled={saving || roundOneScore === ""} onClick={async () => {
            setSaving(true); setSaveError(""); setSaveMessage("");
            try {
              const response = await fetch(`/api/admin/evaluation/${team.id}/scores`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ score: Number(roundOneScore), rationale: roundOneRationale }) });
              const data = await response.json();
              if (!response.ok || !data.ok) throw new Error(data.error ?? "Could not save the score.");
              const savedScore = Number(data.score.score);
              onSaved(savedScore, roundOneRationale);
              setRoundOneScore(String(savedScore));
              setSaveMessage("Round 1 score saved.");
            } catch (error) {
              setSaveError(error instanceof Error ? error.message : "Could not save the score.");
            } finally { setSaving(false); }
          }} className="mt-3 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Saving…" : "Save Round 1 score"}</button>
        </section>
      </div>
      <div className="flex justify-end gap-3 border-t p-4">
        <button type="button" onClick={onClose} className="rounded-md border px-3 py-2 text-sm hover:bg-muted">Close</button>
        <Link href={`/admin/evaluation/${team.id}`} className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground hover:opacity-90">Open full team page</Link>
      </div>
    </div>
  </div>;
}

function scoreTotal(team: EvaluationTeam) {
  return (team.first_round_score ?? 0) + (team.second_round_score ?? 0) + (team.third_round_score ?? 0) + (team.final_round_score ?? 0);
}

/** Inline entry for the 40-mark final round. Saves on blur or Enter; blank clears the mark. */
function FinalScoreCell({ team, onSaved }: { team: EvaluationTeam; onSaved: (score: number | null) => void }) {
  const saved = team.final_round_score === null ? "" : String(team.final_round_score);
  const [value, setValue] = useState(saved);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => { setValue(saved); }, [saved]);

  async function save() {
    const trimmed = value.trim();
    if (trimmed === saved) return;
    const num = trimmed === "" ? null : Number(trimmed);
    if (num !== null && (!Number.isFinite(num) || num < 0 || num > 40)) {
      setState("error"); setError("Enter 0–40"); return;
    }
    setState("saving"); setError("");
    try {
      const response = await fetch(`/api/admin/evaluation/${team.id}/scores`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ round: "FINAL_ROUND", score: num }) });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Could not save");
      onSaved(num);
      setState("saved");
    } catch (e) {
      setState("error"); setError(e instanceof Error ? e.message : "Could not save");
    }
  }

  return <div className="flex items-center gap-2">
    <input type="number" min="0" max="40" step="0.5" value={value} disabled={state === "saving"} aria-label={`Final round marks for ${team.team_name}`} placeholder="—"
      onChange={(event) => { setValue(event.target.value); setState("idle"); }}
      onBlur={save}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
      className="h-8 w-20 rounded-md border bg-background px-2 font-mono text-sm tabular-nums" />
    <span className="text-xs text-muted-foreground">/40</span>
    {state === "saving" && <span className="text-xs text-muted-foreground">…</span>}
    {state === "saved" && <span className="text-xs text-success">Saved</span>}
    {state === "error" && <span className="text-xs text-destructive">{error}</span>}
  </div>;
}
