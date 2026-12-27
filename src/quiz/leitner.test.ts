import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, toDay } from './day'
import { BOX_INTERVAL_DAYS, emptyProgress, isDue, nextCard, recordAnswer, type CardState } from './leitner'

const now = new Date('2026-12-27T10:00:00Z')
const today = '2026-12-27'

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
  it('has the intervals of the plan: 1, 2, 4, 8 and 16 days', () => {
    expect(BOX_INTERVAL_DAYS).toEqual({ 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 })
  })

  it('moves a new question answered correctly to box 2, due in two days', () => {
    expect(nextCard(undefined, true, today, now)).toEqual({
      box: 2, due: '2026-12-29', seen: 1, correct: 1, lastAnswered: now.toISOString(), lastCorrect: true,
    })
  })

  it('puts a new question answered wrong in box 1, due tomorrow', () => {
    expect(nextCard(undefined, false, today, now)).toMatchObject({ box: 1, due: '2026-12-28', seen: 1, correct: 0 })
  })

  it('climbs one box per correct answer on its due day, up to box 5 every 16 days', () => {
    let card: CardState | undefined
    let day = today
    const boxes: number[] = []
    const gaps: number[] = []
    for (let i = 0; i < 6; i++) {
      card = nextCard(card, true, day, now)
      boxes.push(card.box)
      gaps.push(daysBetween(day, card.due))
      day = card.due
    }
    expect(boxes).toEqual([2, 3, 4, 5, 5, 5])
    expect(gaps).toEqual([2, 4, 8, 16, 16, 16])
    expect(card).toMatchObject({ seen: 6, correct: 6 })
  })

  it('sends a missed question back to box 1, due the next day', () => {
    const mastered: CardState = { box: 5, due: today, seen: 5, correct: 5, lastAnswered: '', lastCorrect: true }
    expect(nextCard(mastered, false, today, now)).toMatchObject({ box: 1, due: '2026-12-28', seen: 6, correct: 5, lastCorrect: false })
  })

  it('does not move a question up when answered before it is due', () => {
    const card: CardState = { box: 3, due: '2026-12-30', seen: 2, correct: 2, lastAnswered: '', lastCorrect: true }
    expect(nextCard(card, true, today, now)).toMatchObject({ box: 3, due: '2026-12-30', seen: 3, correct: 3 })
    expect(nextCard(card, false, today, now)).toMatchObject({ box: 1, due: '2026-12-28' })
  })

  it('counts an overdue question as due', () => {
    const card: CardState = { box: 2, due: '2026-12-20', seen: 1, correct: 1, lastAnswered: '', lastCorrect: true }
    expect(isDue(card, today)).toBe(true)
    expect(nextCard(card, true, today, now)).toMatchObject({ box: 3, due: '2026-12-31' })
  })

  it('records an answer without changing the input', () => {
    const before = emptyProgress()
    const after = recordAnswer(before, 'q-1', true, today, now)
    expect(before.cards).toEqual({})
    expect(after.cards['q-1']).toMatchObject({ box: 2 })
  })
})
