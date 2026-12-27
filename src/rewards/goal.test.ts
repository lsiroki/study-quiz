import { describe, expect, it } from 'vitest'
import { goalProgress } from './goal'
import type { FinishedQuiz } from './stars'

const quiz = (id: string, finishedAt: string, stars: number): FinishedQuiz => ({
  id,
  kind: 'daily',
  day: finishedAt.slice(0, 10),
  finishedAt,
  asked: 10,
  correct: 9,
  stars,
  topicIds: ['a'],
})

describe('goalProgress', () => {
  const goal = { title: 'Eis', stars: 10, setAt: '2026-12-20T00:00:00.000Z' }

  it('counts only the stars since the goal was set', () => {
    const quizzes = [quiz('old', '2026-12-19T10:00:00.000Z', 3), quiz('a', '2026-12-21T10:00:00.000Z', 3), quiz('b', '2026-12-22T10:00:00.000Z', 1)]
    expect(goalProgress(goal, quizzes)).toEqual({ goal, earned: 4, missing: 6, ratio: 0.4, reached: false })
  })

  it('is reached at the goal’s stars, the bar full even beyond', () => {
    const quizzes = [1, 2, 3, 4].map((n) => quiz(`q${n}`, `2026-12-2${n}T10:00:00.000Z`, 3))
    expect(goalProgress(goal, quizzes)).toMatchObject({ earned: 12, missing: 0, ratio: 1, reached: true })
  })
})
