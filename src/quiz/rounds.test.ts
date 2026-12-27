import { describe, expect, it } from 'vitest'
import type { CardState } from './leitner'
import type { Question } from './model'
import type { TopicDeck } from './pick'
import { seededRandom } from './random'
import { nextDailyRound, roundsDone, scoreRatio, type QuizRecord } from './rounds'

const today = '2026-12-27'

const question = (id: string): Question => ({
  id, type: 'tf', prompt: `Aussage ${id}`, answer: true, difficulty: 1, explanation: '', createdAt: '2026-12-20T00:00:00Z',
})

const card = (box: number, due: string): CardState => ({
  box, due, seen: 1, correct: 1, lastAnswered: '2026-12-27T08:00:00Z', lastCorrect: true, introduced: today,
})

const record = (kind: QuizRecord['kind'], day: string): QuizRecord => ({
  id: `${kind}-${day}`, kind, day, finishedAt: `${day}T10:00:00Z`, asked: 10, correct: 8,
})

const bank = Array.from({ length: 12 }, (_, i) => question(`n${i}`))
const fresh: TopicDeck = { topicId: 'Flüsse', questions: bank, progress: { cards: {} } }

describe('roundsDone', () => {
  it('counts only today’s finished daily rounds', () => {
    const history = [record('daily', today), record('mixed', today), record('daily', '2026-12-26'), record('daily', today)]
    expect(roundsDone(history, today)).toBe(2)
    expect(roundsDone([], today)).toBe(0)
  })
})

describe('nextDailyRound', () => {
  it('starts with round 1 of 3', () => {
    const round = nextDailyRound(fresh, [], { today, random: seededRandom(1) })
    expect(round).toMatchObject({ done: false, round: 1, of: 3 })
    expect(round.done === false && round.items.length).toBe(10)
  })

  it('numbers the next round after the finished ones', () => {
    const round = nextDailyRound(fresh, [record('daily', today)], { today, random: seededRandom(1) })
    expect(round).toMatchObject({ done: false, round: 2, of: 3 })
  })

  it('is done after three rounds, even with questions left', () => {
    const history = [record('daily', today), record('daily', today), record('daily', today)]
    expect(nextDailyRound(fresh, history, { today })).toEqual({ done: true, played: 3, of: 3 })
  })

  it('is done when nothing is due or new', () => {
    const cards = Object.fromEntries(bank.map((q) => [q.id, card(2, '2026-12-28')]))
    const deck: TopicDeck = { ...fresh, progress: { started: today, cards } }
    expect(nextDailyRound(deck, [record('daily', today)], { today })).toEqual({ done: true, played: 1, of: 3 })
  })

  it('brings back a question answered wrong in the next round', () => {
    const cards = Object.fromEntries(bank.map((q) => [q.id, card(2, '2026-12-28')]))
    cards.n3 = { ...card(1, today), lastCorrect: false }
    const deck: TopicDeck = { ...fresh, progress: { started: today, cards } }
    const round = nextDailyRound(deck, [record('daily', today)], { today })
    expect(round.done === false && round.items.map((item) => item.question.id)).toEqual(['n3'])
  })
})

describe('scoreRatio', () => {
  it('is the share of right answers', () => {
    expect(scoreRatio({ asked: 10, correct: 7 })).toBe(0.7)
    expect(scoreRatio({ asked: 0, correct: 0 })).toBe(0)
  })
})
