import { describe, expect, it } from 'vitest'
import type { CardState, Progress } from './leitner'
import type { Difficulty, Question } from './model'
import { dueCount, newQuota, pickDailyQuiz, pickMixedReview, type TopicDeck } from './pick'
import { scramble, seededRandom, shuffle } from './random'

const today = '2026-12-27'

const question = (id: string, difficulty: Difficulty = 1): Question => ({
  id, type: 'tf', prompt: `Aussage ${id}`, answer: true, difficulty, explanation: '', createdAt: '2026-12-20T00:00:00Z',
})

const card = (box: number, due: string, introduced = '2026-12-20'): CardState => ({
  box, due, seen: 1, correct: 1, lastAnswered: '2026-12-20T00:00:00Z', lastCorrect: true, introduced,
})

/** Twelve new questions, four of each difficulty. */
const bank = Array.from({ length: 12 }, (_, i) => question(`n${i}`, ((i % 3) + 1) as Difficulty))

const deck = (questions: Question[], cards: Progress['cards'] = {}, topicId = 'Flüsse', started?: string): TopicDeck => ({
  topicId, questions, progress: { cards, ...(started || Object.keys(cards).length ? { started: started ?? '2026-12-20' } : {}) },
})

const ids = (items: { question: Question }[]) => items.map((item) => item.question.id)

describe('pickDailyQuiz', () => {
  it('picks 10 questions from a bank of new ones, mixed in difficulty', () => {
    const quiz = pickDailyQuiz(deck(bank), { today, random: seededRandom(1) })
    expect(quiz).toHaveLength(10)
    expect(new Set(ids(quiz)).size).toBe(10)
    expect(quiz.every((item) => item.topicId === 'Flüsse')).toBe(true)
    const counts = [1, 2, 3].map((d) => quiz.filter((item) => item.question.difficulty === d).length)
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(3)
    // The order alternates easy, medium, hard while each difficulty lasts.
    expect(quiz.slice(0, 3).map((item) => item.question.difficulty)).toEqual([1, 2, 3])
  })

  it('takes due questions and new ones, never ones not yet due', () => {
    const questions = [question('due1'), question('due2'), question('later'), ...bank.slice(0, 8)]
    const cards = { due1: card(1, '2026-12-27'), due2: card(3, '2026-12-25'), later: card(2, '2026-12-29') }
    const quiz = pickDailyQuiz(deck(questions, cards), { today, random: seededRandom(2) })
    expect(ids(quiz)).toEqual(expect.arrayContaining(['due1', 'due2']))
    expect(ids(quiz)).not.toContain('later')
    expect(quiz).toHaveLength(10)
  })

  it('prefers the most overdue and lowest box when more are due than fit', () => {
    const questions = Array.from({ length: 12 }, (_, i) => question(`d${i}`))
    const cards = Object.fromEntries(questions.map((q, i) => [q.id, card(i < 2 ? 3 : 1, '2026-12-27')]))
    cards.d0 = card(3, '2026-12-01')
    const quiz = pickDailyQuiz(deck(questions, cards), { today, random: seededRandom(3) })
    expect(ids(quiz)).toContain('d0')
    expect(ids(quiz)).not.toContain('d1')
  })

  it('keeps room for new questions when many are due, at the pace of the first two days', () => {
    const dueOnes = Array.from({ length: 12 }, (_, i) => question(`d${i}`))
    const cards = Object.fromEntries(dueOnes.map((q) => [q.id, card(1, today, today)]))
    // Started today, 12 introduced already, 18 still new: 15 a day, so 3 more today, 5 a round at most.
    const topic = deck([...dueOnes, ...bank, ...bank.slice(0, 6).map((q) => ({ ...q, id: `m${q.id}` }))], cards, 'Flüsse', today)
    expect(newQuota(topic, today)).toBe(3)
    const quiz = pickDailyQuiz(topic, { today, random: seededRandom(5) })
    expect(ids(quiz).filter((id) => !id.startsWith('d'))).toHaveLength(3)
    expect(quiz).toHaveLength(10)
  })

  it('brings new questions in over two days, spread over the day’s rounds', () => {
    const thirty = Array.from({ length: 30 }, (_, i) => question(`n${i}`))
    expect(newQuota(deck(thirty), today)).toBe(5) // 15 today, a third of them per round
    expect(newQuota(deck(thirty.slice(0, 20), {}, 'Flüsse', '2026-12-26'), today)).toBe(7) // the last day: all 20
    expect(newQuota(deck([]), today)).toBe(0)
  })

  it('starts the pace again for questions added later (a top-up)', () => {
    const later = Array.from({ length: 30 }, (_, i) => ({ ...question(`t${i}`), createdAt: '2027-01-05T09:00:00Z' }))
    const old = { n0: card(4, '2027-01-10') }
    expect(newQuota(deck([question('n0'), ...later], old, 'Flüsse', '2026-12-20'), '2027-01-05')).toBe(5)
  })

  it('fills up with questions not yet due only when asked to, those due soonest first', () => {
    const questions = Array.from({ length: 12 }, (_, i) => question(`s${i}`))
    const cards = Object.fromEntries(questions.map((q, i) => [q.id, card(2, i < 10 ? '2026-12-28' : '2026-12-29')]))
    expect(pickDailyQuiz(deck(questions, cards), { today })).toEqual([])
    const quiz = pickDailyQuiz(deck(questions, cards), { today, random: seededRandom(4), fillAhead: true })
    expect(ids(quiz).sort()).toEqual(questions.slice(0, 10).map((q) => q.id).sort())
  })

  it('gives the whole bank when it has fewer than 10 questions', () => {
    expect(pickDailyQuiz(deck(bank.slice(0, 4)), { today })).toHaveLength(4)
    expect(pickDailyQuiz(deck([]), { today })).toEqual([])
  })

  it('takes the count it is given', () => {
    expect(pickDailyQuiz(deck(bank), { today, count: 5 })).toHaveLength(5)
  })

  it('ignores cards of questions no longer in the bank', () => {
    const quiz = pickDailyQuiz(deck(bank.slice(0, 2), { gone: card(1, '2026-12-01') }), { today })
    expect(ids(quiz).sort()).toEqual(['n0', 'n1'])
  })
})

describe('pickMixedReview', () => {
  const topic = (name: string, dueQuestions: number, laterQuestions = 0, fresh = 0) => {
    const questions = [
      ...Array.from({ length: dueQuestions }, (_, i) => question(`${name}-due${i}`)),
      ...Array.from({ length: laterQuestions }, (_, i) => question(`${name}-later${i}`)),
      ...Array.from({ length: fresh }, (_, i) => question(`${name}-new${i}`)),
    ]
    const cards: Progress['cards'] = {}
    for (let i = 0; i < dueQuestions; i++) cards[`${name}-due${i}`] = card(1, '2026-12-26')
    for (let i = 0; i < laterQuestions; i++) cards[`${name}-later${i}`] = card(3, addDay(i))
    return deck(questions, cards, name)
  }
  const addDay = (i: number) => `2027-01-0${i + 1}`

  it('draws due questions from every topic in turn', () => {
    const quiz = pickMixedReview([topic('A', 20), topic('B', 3), topic('C', 20)], { today, random: seededRandom(5) })
    expect(quiz).toHaveLength(10)
    const perTopic = (name: string) => quiz.filter((item) => item.topicId === name).length
    expect(perTopic('B')).toBe(3)
    expect(perTopic('A')).toBeGreaterThanOrEqual(3)
    expect(perTopic('C')).toBeGreaterThanOrEqual(3)
    expect(quiz.every((item) => item.question.id.includes('-due'))).toBe(true)
  })

  it('never includes new questions, and fills up with the soonest due only when asked to', () => {
    expect(ids(pickMixedReview([topic('A', 2, 5, 10), topic('B', 1, 5, 10)], { today })).sort()).toEqual(['A-due0', 'A-due1', 'B-due0'])
    const quiz = pickMixedReview([topic('A', 2, 5, 10), topic('B', 1, 5, 10)], { today, random: seededRandom(6), fillAhead: true })
    expect(quiz).toHaveLength(10)
    expect(ids(quiz).some((id) => id.includes('-new'))).toBe(false)
    expect(ids(quiz)).toEqual(expect.arrayContaining(['A-due0', 'A-due1', 'B-due0']))
    // Seven of the ten "later" ones: the latest-due of each topic is left out.
    expect(ids(quiz)).not.toContain('A-later4')
    expect(ids(quiz)).not.toContain('B-later4')
  })

  it('is empty when the child has answered nothing yet', () => {
    expect(pickMixedReview([topic('A', 0, 0, 10)], { today })).toEqual([])
  })
})

describe('dueCount', () => {
  it('counts due questions, not new ones', () => {
    const cards = { n0: card(1, '2026-12-27'), n1: card(1, '2026-12-28') }
    expect(dueCount(deck(bank, cards), today)).toBe(1)
  })
})

describe('random', () => {
  it('is repeatable with a seed', () => {
    expect(shuffle(bank, seededRandom(9))).toEqual(shuffle(bank, seededRandom(9)))
    expect(shuffle([1, 2, 3, 4, 5], seededRandom(9)).sort()).toEqual([1, 2, 3, 4, 5])
  })

  it('scrambles into an order different from the original', () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(scramble(['a', 'b'], seededRandom(seed))).toEqual(['b', 'a'])
    }
    expect(scramble(['a'])).toEqual(['a'])
  })
})
