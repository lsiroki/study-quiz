import { describe, expect, it } from 'vitest'
import type { Mastery } from '../quiz/mastery'
import type { QuizRecord } from '../quiz/rounds'
import { rewardQuiz, summarize, type RewardTopic } from './rewards'

const mastery = (total: number, mastered: number): Mastery => ({ total, fresh: 0, learning: total - mastered, mastered, level: mastered / total })
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`
const record = (id: string, d: number, correct: number, stars: number, asked = 10): QuizRecord => ({
  id,
  kind: 'daily',
  day: day(d),
  finishedAt: `${day(d)}T10:00:00.000Z`,
  asked,
  correct,
  stars,
})
const goal = { title: 'Kino', stars: 12, setAt: '2026-12-01T00:00:00.000Z' }

describe('rewards', () => {
  // Six days in a row up to yesterday, 11 stars.
  const history = [record('d21', 21, 9, 3), record('d22', 22, 8, 2), record('d23', 23, 5, 1), record('d24', 24, 7, 2), record('d25', 25, 5, 1), record('d26', 26, 7, 2)]
  const topics = (extra: QuizRecord[] = [], mastered = 5): RewardTopic[] => [
    { id: 'roemer', title: 'Die Römer', history: [...history, ...extra], mastery: mastery(6, mastered) },
  ]
  const now = new Date('2026-12-27T10:05:00.000Z')

  it('sums up stars, streak, badges and the goal', () => {
    const summary = summarize({ badges: [], goal }, topics(), day(27))
    expect(summary).toMatchObject({
      stars: 11,
      streak: { current: 6, longest: 6, playedToday: false },
      badges: [],
      goal: { earned: 11, missing: 1, reached: false },
    })
  })

  it('names what a quiz brought: its stars, new badges and the goal reached', () => {
    const quiz = record('today', 27, 10, 3)
    const result = rewardQuiz({ badges: [], goal }, topics([quiz], 6), 'today', day(27), now)
    expect(result.stars).toBe(3)
    expect(result.newBadges.map((b) => b.id)).toEqual(['first-perfect', 'topic-mastered:roemer', 'streak-7'])
    expect(result.newBadges.every((b) => b.earnedAt === now.toISOString())).toBe(true)
    expect(result.goalReached).toBe(true)
    expect(result.streakExtended).toBe(true)
    expect(result.rewards.badges).toHaveLength(3)
    expect(result.summary).toMatchObject({ stars: 14, streak: { current: 7 }, goal: { reached: true } })
  })

  it('celebrates a goal only the first time it is reached', () => {
    const first = rewardQuiz({ badges: [], goal }, topics([record('a', 27, 10, 3)]), 'a', day(27), now)
    expect(first.goalReached).toBe(true)
    const second = rewardQuiz(first.rewards, topics([record('a', 27, 10, 3), record('b', 27, 9, 3)]), 'b', day(27), now)
    expect(second.goalReached).toBe(false)
    expect(second.streakExtended).toBe(false)
    expect(second.newBadges).toEqual([])
  })

  it('earns nothing new from a quiz under 50 %', () => {
    const result = rewardQuiz({ badges: [] }, topics([record('bad', 26, 2, 0)]), 'bad', day(26), now)
    expect(result).toMatchObject({ stars: 0, newBadges: [], goalReached: false })
    expect(result.summary.goal).toBeUndefined()
  })
})
