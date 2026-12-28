import { isMastered, type CardState, type Progress } from './leitner'
import type { Question } from './model'
import { SCHEDULE, type Schedule } from './schedule'

/**
 * The parent's review of a topic's questions (D-29): each question with how the child answered it,
 * and the questions the parent flagged as wrong, which are no longer asked.
 */

export const isFlagged = (question: Pick<Question, 'flagged'>): boolean => question.flagged !== undefined

/** The questions a child is asked: the bank without the flagged ones. */
export const askedQuestions = <T extends Pick<Question, 'flagged'>>(questions: readonly T[]): T[] =>
  questions.filter((q) => !isFlagged(q))

/**
 * How the child did on a question: `new` never asked, `wrong` answered wrong at least once,
 * `right` always answered right. A flagged question is `flagged`, whatever the child did.
 */
export type ReviewResult = 'new' | 'wrong' | 'right' | 'flagged'

export interface QuestionReview {
  question: Question
  /** The child's card, when the child answered it. */
  card?: CardState
  result: ReviewResult
  /** How often the child answered it wrong. */
  wrong: number
  mastered: boolean
}

export function reviewQuestion(question: Question, progress: Progress, schedule: Schedule = SCHEDULE): QuestionReview {
  const card = progress.cards[question.id]
  const wrong = card ? card.seen - card.correct : 0
  const result: ReviewResult = isFlagged(question) ? 'flagged' : !card ? 'new' : wrong > 0 ? 'wrong' : 'right'
  return { question, ...(card ? { card } : {}), result, wrong, mastered: isMastered(card, schedule) }
}

export type ReviewFilter = 'all' | ReviewResult

export const REVIEW_FILTERS: readonly ReviewFilter[] = ['all', 'wrong', 'right', 'new', 'flagged']

/** Every question of the bank, in its order, with the child's results on it. */
export const reviewQuestions = (questions: readonly Question[], progress: Progress, schedule: Schedule = SCHEDULE) =>
  questions.map((q) => reviewQuestion(q, progress, schedule))

/** How many questions each filter shows. */
export function reviewCounts(reviews: readonly QuestionReview[]): Record<ReviewFilter, number> {
  const counts: Record<ReviewFilter, number> = { all: reviews.length, wrong: 0, right: 0, new: 0, flagged: 0 }
  for (const review of reviews) counts[review.result]++
  return counts
}

/**
 * The questions a filter shows: all in the bank's order; those answered wrong with the most
 * mistakes first, since the parent looks there for a question that is itself wrong.
 */
export function filterReviews(reviews: readonly QuestionReview[], filter: ReviewFilter): QuestionReview[] {
  if (filter === 'all') return [...reviews]
  const shown = reviews.filter((r) => r.result === filter)
  return filter === 'wrong' ? shown.sort((a, b) => b.wrong - a.wrong) : shown
}
