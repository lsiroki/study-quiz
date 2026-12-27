import { describe, expect, it } from 'vitest'
import type { Mastery } from '../quiz/mastery'
import { deservedBadges, newBadges, type BadgeInput } from './badges'
import type { FinishedQuiz } from './stars'

const quiz = (over: Partial<FinishedQuiz> = {}): FinishedQuiz => ({
  id: 'q',
  kind: 'daily',
  day: '2026-12-27',
  finishedAt: '2026-12-27T10:00:00.000Z',
  asked: 10,
  correct: 8,
  stars: 2,
  topicIds: ['a'],
  ...over,
})
const mastery = (total: number, mastered: number): Mastery => ({
  total,
  fresh: 0,
  learning: total - mastered,
  mastered,
  level: total === 0 ? 0 : mastered / total,
})
const input = (over: Partial<BadgeInput> = {}): BadgeInput => ({
  quizzes: [],
  streak: { current: 0, longest: 0, playedToday: false },
  topics: [],
  ...over,
})
const ids = (i: BadgeInput) => deservedBadges(i).map((b) => b.id)

describe('badges', () => {
  it('has none to begin with', () => {
    expect(ids(input())).toEqual([])
  })

  it('gives "first perfect quiz" for a quiz with every answer right', () => {
    expect(ids(input({ quizzes: [quiz()] }))).toEqual([])
    expect(ids(input({ quizzes: [quiz(), quiz({ id: 'p', correct: 10, stars: 3 })] }))).toEqual(['first-perfect'])
    expect(ids(input({ quizzes: [quiz({ asked: 0, correct: 0, stars: 0 })] }))).toEqual([])
  })

  it('gives "topic mastered" for each topic whose questions are all mastered', () => {
    const topics = [
      { id: 'a', title: 'Die Römer', mastery: mastery(6, 6) },
      { id: 'b', title: 'Bruchrechnen', mastery: mastery(6, 5) },
      { id: 'c', title: 'Leer', mastery: mastery(0, 0) },
    ]
    expect(deservedBadges(input({ topics }))).toEqual([
      { id: 'topic-mastered:a', kind: 'topic-mastered', topicId: 'a', topicTitle: 'Die Römer' },
    ])
  })

  it('gives "7-day streak" once the longest streak reaches 7 days', () => {
    expect(ids(input({ streak: { current: 6, longest: 6, playedToday: true } }))).toEqual([])
    expect(ids(input({ streak: { current: 0, longest: 7, playedToday: false } }))).toEqual(['streak-7'])
  })

  it('gives "100 stars" from 100 stars in all', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => quiz({ id: `q${i}`, stars: 3, correct: 9 }))
    expect(ids(input({ quizzes: [...many(33)] }))).toEqual([])
    expect(ids(input({ quizzes: [...many(33), quiz({ id: 'x', stars: 1, correct: 5 })] }))).toEqual(['stars-100'])
  })

  it('stamps only the badges not earned yet', () => {
    const now = new Date('2026-12-27T11:00:00.000Z')
    const i = input({ quizzes: [quiz({ correct: 10, stars: 3 })], streak: { current: 7, longest: 7, playedToday: true } })
    const earned = [{ id: 'first-perfect', kind: 'first-perfect' as const, earnedAt: '2026-12-20T10:00:00.000Z' }]
    expect(newBadges(earned, i, now)).toEqual([{ id: 'streak-7', kind: 'streak-7', earnedAt: now.toISOString() }])
  })
})
