import { describe, expect, it } from 'vitest'
import { streak } from './streak'

describe('streak', () => {
  it('counts the days in a row up to today', () => {
    expect(streak(['2026-12-25', '2026-12-26', '2026-12-27'], '2026-12-27')).toEqual({
      current: 3,
      longest: 3,
      playedToday: true,
    })
  })

  it('keeps yesterday’s streak while today has no quiz yet', () => {
    expect(streak(['2026-12-25', '2026-12-26'], '2026-12-27')).toEqual({ current: 2, longest: 2, playedToday: false })
  })

  it('drops to 0 after a whole day without a quiz, keeping the longest', () => {
    expect(streak(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-25'], '2026-12-27')).toEqual({
      current: 0,
      longest: 3,
      playedToday: false,
    })
  })

  it('counts a day with several quizzes once, and runs across months', () => {
    const days = ['2026-11-29', '2026-11-30', '2026-11-30', '2026-12-01', '2026-12-02']
    expect(streak(days, '2026-12-02')).toMatchObject({ current: 4, longest: 4 })
  })

  it('is 0 without any quiz', () => {
    expect(streak([], '2026-12-27')).toEqual({ current: 0, longest: 0, playedToday: false })
  })
})
