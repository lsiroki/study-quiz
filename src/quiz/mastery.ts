import { MASTERED_BOX, type Progress } from './leitner'
import type { Question } from './model'

/**
 * How far one child is with one topic, and when its bank needs topping up. Only questions in the
 * bank count; cards of questions since removed are ignored.
 */
export interface Mastery {
  total: number
  /** Never answered. */
  fresh: number
  /** Answered, in boxes 1 to 4. */
  learning: number
  /** In box 5. */
  mastered: number
  /**
   * For the mastery bar, from 0 to 1: every question counts by its box (new and box 1 count 0,
   * box 5 counts 1), so the bar moves with every step up, not only when a question is mastered.
   */
  level: number
}

export function topicMastery(questions: Question[], progress: Progress): Mastery {
  let fresh = 0
  let learning = 0
  let mastered = 0
  let points = 0
  for (const question of questions) {
    const card = progress.cards[question.id]
    if (!card) fresh++
    else if (card.box === MASTERED_BOX) mastered++
    else learning++
    if (card) points += (card.box - 1) / (MASTERED_BOX - 1)
  }
  const total = questions.length
  return { total, fresh, learning, mastered, level: total === 0 ? 0 : points / total }
}

/** Below this many unmastered questions (new or learning), a topic is topped up for the child. */
export const TOP_UP_THRESHOLD = 15

/** About how many new questions a top-up asks for. */
export const TOP_UP_COUNT = 30

export function unmasteredCount(questions: Question[], progress: Progress): number {
  return questions.filter((q) => progress.cards[q.id]?.box !== MASTERED_BOX).length
}

/** Whether a topic needs new questions for this child: fewer than about 15 left to master. */
export function needsTopUp(questions: Question[], progress: Progress, threshold = TOP_UP_THRESHOLD): boolean {
  return unmasteredCount(questions, progress) < threshold
}
