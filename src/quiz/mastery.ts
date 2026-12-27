import { daysBetween, type Day } from './day'
import { isMastered, type Progress } from './leitner'
import type { Question } from './model'
import { masteredBox, SCHEDULE, type Schedule } from './schedule'

/**
 * How far one child is with one topic, and when its bank needs topping up. Only questions in the
 * bank count; cards of questions since removed are ignored.
 */
export interface Mastery {
  total: number
  /** Never answered. */
  fresh: number
  /** Answered, not yet in the last box. */
  learning: number
  /** In the last box. */
  mastered: number
  /**
   * For the mastery bar, from 0 to 1: every question counts by its box (new and box 1 count 0,
   * the last box counts 1), so the bar moves with every step up, not only when one is mastered.
   */
  level: number
}

export function topicMastery(questions: Question[], progress: Progress, schedule: Schedule = SCHEDULE): Mastery {
  const top = masteredBox(schedule)
  let fresh = 0
  let learning = 0
  let mastered = 0
  let points = 0
  for (const question of questions) {
    const card = progress.cards[question.id]
    if (!card) fresh++
    else if (isMastered(card, schedule)) mastered++
    else learning++
    if (card) points += (Math.min(card.box, top) - 1) / (top - 1)
  }
  const total = questions.length
  return { total, fresh, learning, mastered, level: total === 0 ? 0 : points / total }
}

/**
 * Below this many unmastered questions (new or learning), a topic is topped up for the child, once
 * its learning week is over.
 */
export const TOP_UP_THRESHOLD = 15

/** About how many new questions a top-up asks for: as many as an upload gives. */
export const TOP_UP_COUNT = SCHEDULE.questionsPerUpload

export function unmasteredCount(questions: Question[], progress: Progress, schedule: Schedule = SCHEDULE): number {
  return questions.filter((q) => !isMastered(progress.cards[q.id], schedule)).length
}

export interface TopUpOptions {
  today: Day
  threshold?: number
  schedule?: Schedule
}

/**
 * Whether a topic needs new questions for this child: fewer than about 15 left to master, and the
 * week to learn the topic is over (`learnDays` from the child's first quiz on it). New questions
 * during that week would only stand in the way of learning the bank by the end of it.
 */
export function needsTopUp(questions: Question[], progress: Progress, options: TopUpOptions): boolean {
  const { today, threshold = TOP_UP_THRESHOLD, schedule = SCHEDULE } = options
  if (!progress.started || daysBetween(progress.started, today) < schedule.learnDays) return false
  return unmasteredCount(questions, progress, schedule) < threshold
}
