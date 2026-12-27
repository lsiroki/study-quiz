import type { Day } from '../quiz/day'
import { scoreRatio, type QuizKind, type QuizRecord, type QuizScore } from '../quiz/rounds'

/**
 * Stars per finished quiz, by its score (D-22): 1 star from 50 % right, 2 from 70 %, 3 from 90 %;
 * none below 50 %. A quiz's stars are worked out once when it is finished and kept with it, so
 * changing the thresholds later does not change stars already earned.
 */
export const STAR_THRESHOLDS: readonly number[] = [0.5, 0.7, 0.9]

export const MAX_STARS = STAR_THRESHOLDS.length

export function starsForScore(score: QuizScore): number {
  if (score.asked === 0) return 0
  const ratio = scoreRatio(score)
  return STAR_THRESHOLDS.filter((threshold) => ratio >= threshold).length
}

/** One finished quiz, put together from the history entries of every topic it asked from. */
export interface FinishedQuiz extends QuizScore {
  id: string
  kind: QuizKind
  day: Day
  finishedAt: string
  stars: number
  topicIds: string[]
}

/** A topic's quiz history, as kept in its progress file. */
export interface TopicHistory {
  topicId: string
  history: readonly QuizRecord[]
}

/**
 * Every finished quiz, oldest first. A mixed review has an entry in each topic it asked from, all
 * under one id: they become one quiz, with the counts added up. A record without `stars` (from
 * before stars were kept) gets the stars its score earns.
 */
export function finishedQuizzes(topics: readonly TopicHistory[]): FinishedQuiz[] {
  const byId = new Map<string, FinishedQuiz & { kept?: number }>()
  for (const { topicId, history } of topics) {
    for (const record of history) {
      const quiz = byId.get(record.id)
      if (quiz) {
        quiz.asked += record.asked
        quiz.correct += record.correct
        if (!quiz.topicIds.includes(topicId)) quiz.topicIds.push(topicId)
        quiz.kept ??= record.stars
      } else {
        const { id, kind, day, finishedAt, asked, correct, stars } = record
        byId.set(id, { id, kind, day, finishedAt, asked, correct, stars: 0, topicIds: [topicId], kept: stars })
      }
    }
  }
  return [...byId.values()]
    .map(({ kept, ...quiz }) => ({ ...quiz, stars: kept ?? starsForScore(quiz) }))
    .sort((a, b) => (a.finishedAt < b.finishedAt ? -1 : a.finishedAt > b.finishedAt ? 1 : 0))
}

export const totalStars = (quizzes: readonly FinishedQuiz[]): number =>
  quizzes.reduce((sum, quiz) => sum + quiz.stars, 0)
