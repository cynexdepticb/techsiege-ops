import { CRITERIA } from "@/lib/site";
import { RUBRIC, SCORE_BANDS } from "@/lib/rubric";

/** Full rubric reference: per criterion, what to look for and what each band means. */
export function RubricGuide({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="rounded-lg border">
      <summary className="cursor-pointer px-4 py-3.5 text-sm font-medium">
        Scoring rubric — what each score means
      </summary>
      <div className="space-y-5 border-t p-4">
        <p className="text-sm text-muted-foreground">
          Score each criterion 0–10 on its own. Every criterion carries equal weight; the total is
          the weighted average. Use the full range — a 10 should be rare.
        </p>
        {CRITERIA.map((c) => {
          const g = RUBRIC[c.key];
          return (
            <section key={c.key} className="space-y-2">
              <h3 className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                <span>{c.label}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {Math.round(c.weight * 100)}% of total
                </span>
              </h3>
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                {g.lookFor.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <ul className="divide-y rounded-md border text-xs">
                {SCORE_BANDS.map((b, i) => (
                  <li
                    key={b.label}
                    className="grid grid-cols-[3.25rem_1fr] gap-x-2 gap-y-0.5 px-2.5 py-2 sm:grid-cols-[3.25rem_7rem_1fr]"
                  >
                    <span className="font-mono tabular-nums">
                      {b.min}–{b.max}
                    </span>
                    <span className="font-medium">{b.label}</span>
                    <span className="col-start-2 text-muted-foreground sm:col-start-3">
                      {g.levels[i]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </details>
  );
}
