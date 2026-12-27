import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, toDay } from './day'
import { emptyProgress, isDue, isMastered, nextCard, recordAnswer, type CardState } from './leitner'
import { SCHEDULE, type Schedule } from './schedule'

const now = new Date('2026-12-27T10:00:00Z')
const today = '2026-12-27'

const card = (box: number, due: string): CardState => ({
  box, due, seen: 2, correct: 2, lastAnswered: '', lastCorrect: true, introduced: '2026-12-20',
})

describe('days', () => {
  it('takes the local calendar day', () => {
    expect(toDay(new Date(2026, 11, 27, 23, 59))).toBe('2026-12-27')
    expect(toDay(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01')
  })

  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-27', 1)).toBe('2026-12-28')
    expect(addDays('2026-12-27', 16)).toBe('2027-01-12')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-12-27', '2027-01-12')).toBe(16)
  })
})

describe('Leitner boxes', () => {
  it('has four boxes: later today, tomorrow, tomorrow, and mastered after a week', () => {
    expect(SCHEDULE.intervals).toEqual([0, 1, 1, 7])
  })

  it('moves a new question answered correctly to box 2, due tomorrow', () => {
    expect(nextCard(undefined, true, today, now)).toEqual({
      box: 2, due: '2026-12-28', seen: 1, correct: 1, lastAnswered: now.toISOString(), lastCorrect: true,
      introduced: today,
    })
  })

  it('puts a new question answered wrong in box 1, due again today in the next round', () => {
    expect(nextCard(undefined, false, today, now)).toMatchObject({ box: 1, due: today, seen: 1, correct: 0 })
  })

  it('masters a question with right answers on three days in a row, then brings it back after a week', () => {
    let c: CardState | undefined
    let day = today
    const steps: [number, number][] = []
    for (let i = 0; i < 4; i++) {
      c = nextCard(c, true, day, now)
      steps.push([c.box, daysBetween(day, c.due)])
      day = c.due
    }
    expect(steps).toEqual([[2, 1], [3, 1], [4, 7], [4, 7]])
    expect(isMastered(c)).toBe(true)
    expect(c).toMatchObject({ seen: 4, correct: 4, introduced: today })
  })

  it('lets a question missed in one round climb again from the next round', () => {
    const missed = nextCard(card(3, today), false, today, now)
    expect(missed).toMatchObject({ box: 1, due: today, seen: 3, correct: 2, lastCorrect: false })
    expect(nextCard(missed, true, today, now)).toMatchObject({ box: 2, due: '2026-12-28' })
  })

  it('sends a mastered question that is missed back to box 1', () => {
    expect(nextCard(card(4, today), false, today, now)).toMatchObject({ box: 1, due: today })
  })

  it('does not move a question up when answered before it is due', () => {
    const early = card(2, '2026-12-28')
    expect(nextCard(early, true, today, now)).toMatchObject({ box: 2, due: '2026-12-28', seen: 3, correct: 3 })
    expect(nextCard(early, false, today, now)).toMatchObject({ box: 1, due: today })
  })

  it('counts an overdue question as due', () => {
    const overdue = card(2, '2026-12-20')
    expect(isDue(overdue, today)).toBe(true)
    expect(nextCard(overdue, true, today, now)).toMatchObject({ box: 3, due: '2026-12-28' })
  })

  it('follows another schedule', () => {
    const five: Schedule = { ...SCHEDULE, intervals: [1, 2, 4, 8, 16] }
    expect(nextCard(card(4, today), true, today, now, five)).toMatchObject({ box: 5, due: '2027-01-12' })
    expect(isMastered(card(4, today), five)).toBe(false)
  })

  it('records an answer and the start of the learning week, without changing the input', () => {
    const before = emptyProgress()
    const after = recordAnswer(before, 'q-1', true, today, now)
    expect(before).toEqual({ cards: {} })
    expect(after.started).toBe(today)
    expect(after.cards['q-1']).toMatchObject({ box: 2 })
    expect(recordAnswer(after, 'q-2', true, '2026-12-28', now).started).toBe(today)
  })
})
