import { CRITERIA, SCORE_MAX, SCORE_MIN, type CriterionKey } from "@/lib/site";

export type CriteriaValues = Record<CriterionKey, number>;

/** Weighted total on the 0–10 scale, rounded to 2 dp. Missing criteria count as 0. */
export function weightedTotal(values: Partial<Record<CriterionKey, number>>): number {
  const sum = CRITERIA.reduce((s, c) => s + (values[c.key] ?? 0) * c.weight, 0);
  return Math.round(sum * 100) / 100;
}

/** Reads a stored `criteria` JSON blob defensively; unknown keys are ignored. */
export function readCriteria(raw: unknown): Partial<CriteriaValues> {
  const out: Partial<CriteriaValues> = {};
  if (raw && typeof raw === "object") {
    for (const c of CRITERIA) {
      const v = (raw as Record<string, unknown>)[c.key];
      if (typeof v === "number" && Number.isFinite(v)) {
        out[c.key] = Math.min(SCORE_MAX, Math.max(SCORE_MIN, v));
      }
    }
  }
  return out;
}

export const JUDGING_LOCK_KEY = "judging_locked";
