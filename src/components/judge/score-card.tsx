"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CRITERIA, SCORE_MAX, SCORE_MIN, type CriterionKey } from "@/lib/site";
import { RUBRIC, SCORE_BANDS, bandIndex } from "@/lib/rubric";
import { toast } from "sonner";
import { Save } from "lucide-react";

export type ExistingScore = {
  id: string;
  total: number;
  comments: string;
  values: Partial<Record<CriterionKey, number>>;
};

/**
 * Rubric entry for one team. The weighted total is computed here so the judge
 * sees the consequence of their numbers before saving, and the same weights are
 * applied server-side on submit — the client is only a preview, never the
 * authority.
 *
 * An existing score is loaded into the form rather than shown as a summary, so
 * a judge returning to a team edits their own numbers instead of starting from
 * blanks and wondering what they had entered before.
 */
export function ScoreCard({
  teamId,
  teamName,
  existing,
  locked = false,
  judgeId,
}: {
  teamId: string;
  teamName: string;
  existing: ExistingScore | null;
  /** Judging finalised: the form is read-only for judges. */
  locked?: boolean;
  /** Set by the admin override form: saves on this judge's behalf. */
  judgeId?: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(
      CRITERIA.map((c) => [c.key, existing?.values[c.key] ?? null]),
    ) as Record<CriterionKey, number | null>,
  );
  const [comments, setComments] = useState(existing?.comments ?? "");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // A judge's own submission is final; only the admin override (judgeId set)
  // may reopen an existing score.
  const readOnly = locked || (Boolean(existing) && !judgeId);

  const total = useMemo(
    () =>
      CRITERIA.reduce((sum, c) => {
        const v = values[c.key];
        return v === null ? sum : sum + v * c.weight;
      }, 0),
    [values],
  );

  const filled = CRITERIA.filter((c) => values[c.key] !== null).length;
  const complete = filled === CRITERIA.length;

  async function save() {
    setBusy(true);
    try {
      const res = await fetch(judgeId ? "/api/admin/scores" : "/api/judge/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId, comments, ...values, ...(judgeId ? { judgeId } : {}) }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const first = data.fields ? Object.values(data.fields)[0] : null;
        throw new Error(String(first ?? data.error ?? "Could not save the score."));
      }
      setConfirming(false);
      toast.success(`Scored ${teamName}`);
      router.refresh();
    } catch (e) {
      setConfirming(false);
      toast.error(e instanceof Error ? e.message : "Could not save the score.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border p-3">
      <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
        {CRITERIA.map((c) => (
          <div key={c.key} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label className="text-sm sm:text-xs">
                {c.label}
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {Math.round(c.weight * 100)}%
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label={`${c.label} score`}
              className="grid grid-cols-6 gap-1.5 sm:grid-cols-11 sm:gap-1"
            >
              {Array.from({ length: SCORE_MAX - SCORE_MIN + 1 }, (_, i) => SCORE_MIN + i).map((n) => {
                const on = values[c.key] === n;
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={readOnly}
                    onClick={() => setValues((v) => ({ ...v, [c.key]: n }))}
                    className={`h-11 rounded-md border text-sm font-medium tabular-nums transition-colors disabled:opacity-60 sm:h-9 sm:text-xs ${
                      on
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background hover:bg-muted"
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            {values[c.key] !== null ? (
              <p className="text-xs leading-snug sm:text-[11px]">
                <span className="font-medium">
                  {SCORE_BANDS[bandIndex(values[c.key]!)].label}:
                </span>{" "}
                <span className="text-muted-foreground">
                  {RUBRIC[c.key].levels[bandIndex(values[c.key]!)]}
                </span>
              </p>
            ) : null}
            <div className="flex items-start justify-between gap-2 text-[11px] text-muted-foreground">
              <span title={c.hint}>{c.hint}</span>
              <span className="font-mono tabular-nums">
                {values[c.key] ?? "–"}
                {(values[c.key] ?? 0) * c.weight !== 0 || values[c.key] === 0
                  ? ` · ${((values[c.key] ?? 0) * c.weight).toFixed(2)}`
                  : ""}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${teamId}-comments`} className="text-xs">
          Comments
        </Label>
        <Textarea
          id={`${teamId}-comments`}
          rows={3}
          value={comments}
          onChange={(e) => setComments(e.target.value)}
          placeholder="What stood out? What would you push them on?"
          disabled={readOnly}
          className="text-base sm:text-sm"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm">
          {confirming ? (
            <span className="text-amber-500">You will not be able to edit this after submitting.</span>
          ) : complete ? (
            <span className="font-mono font-medium tabular-nums">
              Weighted total {total.toFixed(2)} / {SCORE_MAX}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {filled} of {CRITERIA.length} criteria scored
            </span>
          )}
        </div>
        {readOnly ? (
          <span className="text-sm text-muted-foreground">
            {locked ? "Judging closed" : "Submitted — final"}
          </span>
        ) : judgeId || confirming ? (
          <div className="flex items-center gap-2 [&>button]:h-11 [&>button]:flex-1 sm:[&>button]:h-8 sm:[&>button]:flex-none">
            {confirming ? (
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Back
              </Button>
            ) : null}
            <Button size="sm" onClick={save} disabled={busy || !complete}>
              <Save className="size-4" />
              {busy ? "Saving…" : judgeId ? (existing ? "Update score" : "Save score") : "Confirm final submission"}
            </Button>
          </div>
        ) : (
          <Button size="sm" className="h-11 w-full sm:h-8 sm:w-auto" onClick={() => setConfirming(true)} disabled={!complete}>
            <Save className="size-4" /> Submit score
          </Button>
        )}
      </div>
    </div>
  );
}
