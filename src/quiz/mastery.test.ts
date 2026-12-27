import { describe, expect, it } from 'vitest'
import type { CardState, Progress } from './leitner'
import { needsTopUp, topicMastery, unmasteredCount } from './mastery'
import type { Question } from './model'

const question = (id: string): Question => ({
  id, type: 'tf', prompt: `Aussage ${id}`, answer: true, difficulty: 1, explanation: '', createdAt: '2026-12-20T00:00:00Z',
})

const card = (box: CardState['box']): CardState => ({
  box, due: '2026-12-28', seen: 1, correct: 1, lastAnswered: '', lastCorrect: true,
})

const bank = (n: number) => Array.from({ length: n }, (_, i) => question(`q${i}`))

/** Progress with the first questions of a bank in the given boxes. */
const progress = (...boxes: CardState['box'][]): Progress => ({
  cards: Object.fromEntries(boxes.map((box, i) => [`q${i}`, card(box)])),
})

describe('topicMastery', () => {
  it('counts new, learning and mastered questions', () => {
    expect(topicMastery(bank(6), progress(1, 3, 5, 5))).toMatchObject({
      total: 6, fresh: 2, learning: 2, mastered: 2,
    })
  })

  it('fills the bar by box: nothing for new and box 1, all for box 5', () => {
    expect(topicMastery(bank(4), progress()).level).toBe(0)
    expect(topicMastery(bank(4), progress(1, 1, 1, 1)).level).toBe(0)
    expect(topicMastery(bank(4), progress(5, 5, 5, 5)).level).toBe(1)
    expect(topicMastery(bank(4), progress(3, 3, 1)).level).toBeCloseTo((0.5 + 0.5) / 4)
  })

  it('is empty for an empty bank and ignores cards of removed questions', () => {
    expect(topicMastery([], progress(5)).level).toBe(0)
    expect(topicMastery(bank(1), progress(1, 5, 5))).toMatchObject({ total: 1, learning: 1, mastered: 0 })
  })
})

describe('top-up', () => {
  it('counts new and learning questions as unmastered', () => {
    expect(unmasteredCount(bank(20), progress(5, 5, 5, 2, 1))).toBe(17)
  })

  it('tops up below 15 unmastered questions', () => {
    const fiveMastered = progress(5, 5, 5, 5, 5)
    expect(needsTopUp(bank(20), fiveMastered)).toBe(false) // 15 left
    expect(needsTopUp(bank(19), fiveMastered)).toBe(true) // 14 left
    expect(needsTopUp(bank(8), progress())).toBe(true) // a small bank
    expect(needsTopUp(bank(50), progress(5, 5, 5))).toBe(false)
  })

  it('takes another threshold', () => {
    expect(needsTopUp(bank(10), progress(), 10)).toBe(false)
    expect(needsTopUp(bank(10), progress(5), 10)).toBe(true)
  })
})
