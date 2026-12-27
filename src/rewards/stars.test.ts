import { describe, expect, it } from 'vitest'
import type { QuizRecord } from '../quiz/rounds'
import { finishedQuizzes, starsForScore, totalStars } from './stars'

const record = (over: Partial<QuizRecord> & Pick<QuizRecord, 'id'>): QuizRecord => ({
  kind: 'daily',
  day: '2026-12-27',
  finishedAt: '2026-12-27T10:00:00.000Z',
  asked: 10,
  correct: 10,
  ...over,
})

describe('starsForScore', () => {
  it('gives 1 star from 50 %, 2 from 70 %, 3 from 90 %', () => {
    const stars = (correct: number, asked = 10) => starsForScore({ asked, correct })
    expect([0, 4, 5, 6, 7, 8, 9, 10].map((c) => stars(c))).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
    expect(stars(1, 2)).toBe(1)
    expect(stars(2, 3)).toBe(1) // 67 %
    expect(stars(7, 8)).toBe(2) // 87.5 %
    expect(stars(1, 1)).toBe(3)
  })

  it('gives none for an empty quiz', () => {
    expect(starsForScore({ asked: 0, correct: 0 })).toBe(0)
  })
})

describe('finishedQuizzes', () => {
  it('joins the entries of a mixed review into one quiz and counts its stars once', () => {
    const quizzes = finishedQuizzes([
      { topicId: 'a', history: [record({ id: 'q1', finishedAt: '2026-12-26T10:00:00.000Z', stars: 3 }), record({ id: 'm', kind: 'mixed', asked: 3, correct: 3, stars: 2 })] },
      { topicId: 'b', history: [record({ id: 'm', kind: 'mixed', asked: 2, correct: 0, stars: 2 })] },
    ])
    expect(quizzes).toHaveLength(2)
    expect(quizzes[1]).toMatchObject({ id: 'm', asked: 5, correct: 3, stars: 2, topicIds: ['a', 'b'] })
    expect(totalStars(quizzes)).toBe(5)
  })

  it('works out the stars of records that have none, from the whole quiz', () => {
    const quizzes = finishedQuizzes([
      { topicId: 'a', history: [record({ id: 'm', kind: 'mixed', asked: 5, correct: 5 })] },
      { topicId: 'b', history: [record({ id: 'm', kind: 'mixed', asked: 5, correct: 0 })] },
    ])
    expect(quizzes[0]!.stars).toBe(1) // 5 of 10
  })

  it('sorts by the time a quiz was finished', () => {
    const quizzes = finishedQuizzes([
      { topicId: 'a', history: [record({ id: 'late', finishedAt: '2026-12-27T12:00:00.000Z' })] },
      { topicId: 'b', history: [record({ id: 'early', finishedAt: '2026-12-25T12:00:00.000Z' })] },
    ])
    expect(quizzes.map((q) => q.id)).toEqual(['early', 'late'])
  })
})
