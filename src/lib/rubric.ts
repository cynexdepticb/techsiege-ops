import type { CriterionKey } from "@/lib/site";

/**
 * Judge-facing guidance for the Hackathon rubric. Keys must match CRITERIA in
 * lib/site.ts (enforced by the type below). Labels and weights live there;
 * this file holds only what a judge reads to decide a number.
 */
export const SCORE_BANDS = [
  { min: 0, max: 2, label: "Missing / weak" },
  { min: 3, max: 4, label: "Basic" },
  { min: 5, max: 6, label: "Solid" },
  { min: 7, max: 8, label: "Strong" },
  { min: 9, max: 10, label: "Outstanding" },
] as const;

export function bandIndex(score: number): number {
  return SCORE_BANDS.findIndex((b) => score >= b.min && score <= b.max);
}

export type CriterionGuide = {
  /** What to look at / ask the team. */
  lookFor: string[];
  /** One descriptor per SCORE_BANDS entry, same order. */
  levels: [string, string, string, string, string];
};

export const RUBRIC: Record<CriterionKey, CriterionGuide> = {
  workingPrototype: {
    lookFor: [
      "Run the core flow live — not slides or a recording",
      "Does it do what the team claims, end to end?",
      "Ask them to try an input they didn't rehearse",
    ],
    levels: [
      "Nothing runs, or only mock screens with no working logic.",
      "Runs partially; the main flow breaks or is faked.",
      "Core flow works for the happy path; rough edges and gaps.",
      "Core flow works reliably, including some edge cases.",
      "Complete, stable and polished; handles unrehearsed input gracefully.",
    ],
  },
  feasibleSolution: {
    lookFor: [
      "Could this be built, deployed and used outside the hackathon?",
      "Realistic about data, cost, users and constraints",
      "Is there a clear path from prototype to real use?",
    ],
    levels: [
      "Unclear what problem it solves, or not realistically buildable.",
      "Idea is plausible but ignores major constraints.",
      "Workable idea; some constraints addressed, others hand-waved.",
      "Realistic and well-scoped; constraints and trade-offs understood.",
      "Convincingly deployable; clear users, costs and next steps.",
    ],
  },
  techStack: {
    lookFor: [
      "Are the tools right for the problem, not just fashionable?",
      "Sensible architecture and separation of concerns",
      "Good use of existing services/APIs instead of rebuilding them",
    ],
    levels: [
      "Tooling is a poor fit or no coherent architecture.",
      "Works but choices are arbitrary or fragile.",
      "Reasonable stack; architecture is understandable but uneven.",
      "Well-chosen stack with clean structure and sound trade-offs.",
      "Excellent fit; elegant architecture the team can justify in depth.",
    ],
  },
  clearExplanation: {
    lookFor: [
      "Can they state the problem and solution in one minute?",
      "Do they know why they made each major decision?",
      "Answers to questions show real understanding of their own work",
    ],
    levels: [
      "Cannot explain the problem or how the solution works.",
      "Explanation is vague or leans on buzzwords.",
      "Clear on what was built; weaker on why and on trade-offs.",
      "Clear, structured explanation; answers questions confidently.",
      "Crisp and insightful; anticipates questions and owns limitations.",
    ],
  },
  presentation: {
    lookFor: [
      "Structure, pacing and use of the time given",
      "Demo is rehearsed and focused on what matters",
      "Whole team engaged; confident delivery",
    ],
    levels: [
      "Disorganised; ran out of time or could not present.",
      "Understandable but rambling or poorly paced.",
      "Adequate structure and delivery; some lulls.",
      "Well-organised, well-timed and engaging demo.",
      "Memorable, polished delivery that makes the value obvious.",
    ],
  },
};
