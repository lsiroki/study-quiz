import type { Day } from './day'
import { pickDailyQuiz, type PickOptions, type QuizItem, type TopicDeck } from './pick'
import { SCHEDULE } from './schedule'

/**
 * The day's quiz rounds (D-19, D-21): a topic has up to `roundsPerDay` rounds a day for a child
 * ("Runde 2 von 3"); a round counts once it is finished. The day is done ("Für heute geschafft")
 * once all its rounds are played or the next round would have no questions.
 */
export type QuizKind = 'daily' | 'mixed'

/**
 * One finished quiz, as kept in the topic's progress file. A mixed review adds an entry to every
 * topic it drew questions from, all under the same `id`, each counting that topic's questions.
 */
export interface QuizRecord {
  id: string
  kind: QuizKind
  day: Day
  /** ISO timestamp. */
  finishedAt: string
  /** Questions asked from this topic, and how many were answered right. */
  asked: number
  correct: number
  /**
   * The stars the whole quiz earned (W5, `src/rewards/stars.ts`); a mixed review has the same on
   * each of its entries. Missing on records from before stars were kept.
   */
  stars?: number
}

/** How many rounds of a topic's daily quiz were finished on `today`. */
export function roundsDone(history: readonly QuizRecord[], today: Day): number {
  return history.filter((record) => record.kind === 'daily' && record.day === today).length
}

export type DailyRound =
  /** The next round: its number (1-based), out of how many, and its questions. */
  | { done: false; round: number; of: number; items: QuizItem[] }
  /** Nothing left today: all rounds played, or nothing due or new. */
  | { done: true; played: number; of: number }

/** The next round of a topic's daily quiz for a child today, or that the day is done. */
export function nextDailyRound(deck: TopicDeck, history: readonly QuizRecord[], options: PickOptions): DailyRound {
  const of = (options.schedule ?? SCHEDULE).roundsPerDay
  const played = roundsDone(history, options.today)
  if (played >= of) return { done: true, played, of }
  const items = pickDailyQuiz(deck, options)
  if (items.length === 0) return { done: true, played, of }
  return { done: false, round: played + 1, of, items }
}

export interface QuizScore {
  asked: number
  correct: number
}

/** The share of right answers, 0 to 1 (0 for an empty quiz). */
export const scoreRatio = ({ asked, correct }: QuizScore): number => (asked === 0 ? 0 : correct / asked)
