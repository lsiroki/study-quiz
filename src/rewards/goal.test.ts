import { describe, expect, it } from 'vitest'
import { goalInput, goalProgress, redeemGoal, removeGoal, setGoal } from './goal'
import type { Rewards } from './rewards'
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

describe('setting and redeeming goals', () => {
  const empty: Rewards = { badges: [] }
  const now = new Date('2026-12-27T10:00:00.000Z')
  const later = new Date('2026-12-28T10:00:00.000Z')

  it('checks a goal the parent enters', () => {
    expect(goalInput('  Eis  essen ', 150)).toEqual({ title: 'Eis essen', stars: 150 })
    expect(goalInput('', 10)).toBeUndefined()
    expect(goalInput('Eis', 0)).toBeUndefined()
    expect(goalInput('Eis', 2.5)).toBeUndefined()
    expect(goalInput('Eis', 1001)).toBeUndefined()
    expect(goalInput('x'.repeat(41), 10)).toBeUndefined()
  })

  it('counts a new goal from when it is set, a changed one from when it was set', () => {
    const set = setGoal(empty, { title: 'Eis', stars: 150 }, now)
    expect(set.goal).toEqual({ title: 'Eis', stars: 150, setAt: now.toISOString() })
    const changed = setGoal(set, { title: 'Großes Eis', stars: 100 }, later)
    expect(changed.goal).toEqual({ title: 'Großes Eis', stars: 100, setAt: now.toISOString() })
    expect(removeGoal(changed)).toEqual({ badges: [] })
  })

  it('moves a redeemed goal to the list, and the next one counts from then on', () => {
    const set = setGoal(empty, { title: 'Eis', stars: 10 }, now)
    const redeemed = redeemGoal(set, later)
    expect(redeemed.goal).toBeUndefined()
    expect(redeemed.redeemed).toEqual([{ title: 'Eis', stars: 10, setAt: now.toISOString(), redeemedAt: later.toISOString() }])
    const next = setGoal(redeemed, { title: 'Kino', stars: 20 }, later)
    expect(next.goal!.setAt).toBe(later.toISOString())
    const quizzes = [quiz('a', '2026-12-27T12:00:00.000Z', 3), quiz('b', '2026-12-28T12:00:00.000Z', 2)]
    expect(goalProgress(next.goal!, quizzes).earned).toBe(2)
    expect(redeemGoal(empty, later)).toEqual({ badges: [] })
  })
})
