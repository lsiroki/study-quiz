import type { FinishedQuiz } from './stars'

/**
 * The reward goal the parent sets for a child ("150 ⭐ = Eis", D-22): it counts the stars of the
 * quizzes finished since it was set. Reaching it is celebrated once; the parent then marks it
 * redeemed in the parent area (W6) and may set the next one.
 */
export interface RewardGoal {
  /** What the child gets, e.g. "Eis". */
  title: string
  /** The stars needed. */
  stars: number
  /** ISO timestamp: stars count from quizzes finished from then on. */
  setAt: string
}

export interface GoalProgress {
  goal: RewardGoal
  /** Stars earned towards it (may be more than needed). */
  earned: number
  /** Stars still missing, 0 once reached. */
  missing: number
  /** For the progress bar, 0 to 1. */
  ratio: number
  reached: boolean
}

export function goalProgress(goal: RewardGoal, quizzes: readonly FinishedQuiz[]): GoalProgress {
  const earned = quizzes.filter((quiz) => quiz.finishedAt >= goal.setAt).reduce((sum, quiz) => sum + quiz.stars, 0)
  const target = Math.max(1, goal.stars)
  return {
    goal,
    earned,
    missing: Math.max(0, target - earned),
    ratio: Math.min(1, earned / target),
    reached: earned >= target,
  }
}
