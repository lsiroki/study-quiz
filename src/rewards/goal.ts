import type { FinishedQuiz } from './stars'

/**
 * The reward goal the parent sets for a child ("150 ⭐ = Eis", D-22): it counts the stars of the
 * quizzes finished since it was set. Reaching it is celebrated once; the parent then marks it
 * redeemed in the parent area (W6) and may set the next one, which counts from then on.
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

/** A goal the parent marked redeemed ("eingelöst"), kept so the parent area can list them. */
export interface RedeemedGoal extends RewardGoal {
  /** ISO timestamp. */
  redeemedAt: string
}

/** The longest goal title and the most stars a goal may ask for. */
export const GOAL_TITLE_MAX = 40
export const GOAL_STARS_MAX = 1000

/** A goal as the parent enters it; `undefined` when the title is empty or the stars are not 1 to 1000. */
export function goalInput(title: string, stars: number): { title: string; stars: number } | undefined {
  const trimmed = title.trim().replace(/\s+/g, ' ')
  if (!trimmed || trimmed.length > GOAL_TITLE_MAX) return undefined
  if (!Number.isInteger(stars) || stars < 1 || stars > GOAL_STARS_MAX) return undefined
  return { title: trimmed, stars }
}

interface GoalState {
  goal?: RewardGoal
  redeemed?: RedeemedGoal[]
}

/**
 * Sets the goal. A new goal counts stars from `now`; changing the goal that is set (its title or
 * stars) keeps counting from when it was set, so the stars earned towards it stay.
 */
export function setGoal<T extends GoalState>(state: T, input: { title: string; stars: number }, now: Date): T {
  const setAt = state.goal?.setAt ?? now.toISOString()
  return { ...state, goal: { title: input.title, stars: input.stars, setAt } }
}

/** Takes the goal away without redeeming it. */
export function removeGoal<T extends GoalState>(state: T): T {
  const rest = { ...state }
  delete rest.goal
  return rest
}

/** Marks the goal redeemed: it moves to `redeemed`, and there is no goal until the next is set. */
export function redeemGoal<T extends GoalState>(state: T, now: Date): T {
  if (!state.goal) return state
  const redeemed: RedeemedGoal = { ...state.goal, redeemedAt: now.toISOString() }
  return { ...removeGoal(state), redeemed: [...(state.redeemed ?? []), redeemed] }
}
