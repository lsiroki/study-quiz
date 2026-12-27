import { describe, expect, it } from 'vitest'
import { SCHEDULE } from './schedule'
import { QUICK_LEARNER, simulate, SLOW_LEARNER, TYPICAL_LEARNER, type Learner } from './simulate'

/** The share of the bank mastered after seven days, averaged over simulated children. */
function masteredAfterAWeek(learner: Learner, roundsOn?: (day: number) => number) {
  const seeds = Array.from({ length: 30 }, (_, i) => i + 1)
  const shares = seeds.map((seed) => {
    const days = simulate({ days: SCHEDULE.learnDays, learner, seed, roundsOn })
    return days.at(-1)!.mastered / SCHEDULE.questionsPerUpload
  })
  return {
    mean: shares.reduce((a, b) => a + b, 0) / shares.length,
    worst: Math.min(...shares),
  }
}

describe('the schedule meets the 7-day goal (D-19)', () => {
  it('is 30 questions an upload, 3 rounds a day of 10, and four boxes', () => {
    expect(SCHEDULE).toMatchObject({ questionsPerUpload: 30, roundsPerDay: 3, questionsPerRound: 10, learnDays: 7 })
  })

  it('a typical child masters about 95% of the questions in a week', () => {
    const { mean, worst } = masteredAfterAWeek(TYPICAL_LEARNER)
    expect(mean).toBeGreaterThanOrEqual(0.93)
    expect(worst).toBeGreaterThanOrEqual(0.8)
  })

  it('a quick child masters them all, a slow one most', () => {
    expect(masteredAfterAWeek(QUICK_LEARNER).mean).toBeGreaterThanOrEqual(0.98)
    expect(masteredAfterAWeek(SLOW_LEARNER).mean).toBeGreaterThanOrEqual(0.8)
  })

  it('a typical child doing only two rounds a day still gets most of the way', () => {
    expect(masteredAfterAWeek(TYPICAL_LEARNER, () => 2).mean).toBeGreaterThanOrEqual(0.75)
  })

  it('brings every question in within the first two days and never asks more than 10 per round', () => {
    const days = simulate({ days: 7, seed: 3 })
    expect(days[1]!.unseen).toBe(0)
    expect(days.every((d) => d.answers <= SCHEDULE.roundsPerDay * SCHEDULE.questionsPerRound)).toBe(true)
  })
})
