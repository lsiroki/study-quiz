import { describe, expect, it } from 'vitest'
import type { CardState, Progress } from './leitner'
import { needsTopUp, topicMastery, TOP_UP_COUNT, unmasteredCount } from './mastery'
import type { Question } from './model'

const question = (id: string): Question => ({
  id, type: 'tf', prompt: `Aussage ${id}`, answer: true, difficulty: 1, explanation: '', createdAt: '2026-12-20T00:00:00Z',
})

const card = (box: number): CardState => ({
  box, due: '2026-12-28', seen: 1, correct: 1, lastAnswered: '', lastCorrect: true, introduced: '2026-12-20',
})

const bank = (n: number) => Array.from({ length: n }, (_, i) => question(`q${i}`))

/** Progress with the first questions of a bank in the given boxes, started on the 20th. */
const progress = (...boxes: number[]): Progress => ({
  started: '2026-12-20',
  cards: Object.fromEntries(boxes.map((box, i) => [`q${i}`, card(box)])),
})

describe('topicMastery', () => {
  it('counts new, learning and mastered questions', () => {
    expect(topicMastery(bank(6), progress(1, 3, 4, 4))).toMatchObject({
      total: 6, fresh: 2, learning: 2, mastered: 2,
    })
  })

  it('fills the bar by box: nothing for new and box 1, all for the last box', () => {
    expect(topicMastery(bank(4), progress()).level).toBe(0)
    expect(topicMastery(bank(4), progress(1, 1, 1, 1)).level).toBe(0)
    expect(topicMastery(bank(4), progress(4, 4, 4, 4)).level).toBe(1)
    expect(topicMastery(bank(3), progress(2, 3, 1)).level).toBeCloseTo((1 / 3 + 2 / 3) / 3)
  })

  it('is empty for an empty bank and ignores cards of removed questions', () => {
    expect(topicMastery([], progress(4)).level).toBe(0)
    expect(topicMastery(bank(1), progress(1, 4, 4))).toMatchObject({ total: 1, learning: 1, mastered: 0 })
  })
})

describe('top-up', () => {
  const week = { today: '2026-12-27' }

  it('counts new and learning questions as unmastered', () => {
    expect(unmasteredCount(bank(20), progress(4, 4, 4, 2, 1))).toBe(17)
  })

  it('tops up below 15 unmastered questions once the learning week is over', () => {
    const fiveMastered = progress(4, 4, 4, 4, 4)
    expect(needsTopUp(bank(20), fiveMastered, week)).toBe(false) // 15 left
    expect(needsTopUp(bank(19), fiveMastered, week)).toBe(true) // 14 left
    expect(needsTopUp(bank(30), progress(...Array<number>(30).fill(4)), week)).toBe(true)
  })

  it('waits for the end of the learning week', () => {
    const mastered = progress(...Array<number>(30).fill(4))
    expect(needsTopUp(bank(30), mastered, { today: '2026-12-26' })).toBe(false)
    expect(needsTopUp(bank(30), { cards: {} }, week)).toBe(false)
  })

  it('counts the week from the newest questions when they came later (a top-up, more material)', () => {
    const mastered = progress(...Array<number>(30).fill(4))
    const toppedUp = [...bank(30), { ...question('new'), createdAt: '2026-12-24T10:00:00Z' }]
    expect(needsTopUp(toppedUp, mastered, { today: '2026-12-30' })).toBe(false)
    expect(needsTopUp(toppedUp, mastered, { today: '2026-12-31' })).toBe(true)
    // Questions older than the first quiz do not move the week.
    expect(needsTopUp(bank(30), { ...mastered, started: '2026-12-21' }, { today: '2026-12-28' })).toBe(true)
  })

  it('takes another threshold, and asks for as many questions as an upload gives', () => {
    expect(needsTopUp(bank(10), progress(), { ...week, threshold: 10 })).toBe(false)
    expect(needsTopUp(bank(10), progress(4), { ...week, threshold: 10 })).toBe(true)
    expect(TOP_UP_COUNT).toBe(30)
  })
})
