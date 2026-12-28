import { describe, expect, it } from 'vitest'
import type { CardState, Progress } from './leitner'
import type { Question } from './model'
import { askedQuestions, filterReviews, reviewCounts, reviewQuestion, reviewQuestions } from './review'

const q = (id: string, extra: Partial<Question> = {}): Question =>
  ({
    id, type: 'tf', prompt: `Aussage ${id}`, answer: true, difficulty: 1, explanation: '',
    createdAt: '2026-12-20T10:00:00Z', ...extra,
  }) as Question

const card = (seen: number, correct: number, box = 2, lastCorrect = true): CardState => ({
  box, due: '2026-12-28', seen, correct, lastAnswered: '2026-12-27T10:00:00Z', lastCorrect, introduced: '2026-12-20',
})

describe('reviewing questions', () => {
  const progress: Progress = {
    started: '2026-12-20',
    cards: { a: card(3, 3, 4), b: card(4, 1, 1, false), c: card(2, 1), e: card(1, 0, 1, false) },
  }
  const bank = [q('a'), q('b'), q('c'), q('d'), q('e', { flagged: '2026-12-28T09:00:00Z' })]

  it('leaves the flagged questions out of what is asked', () => {
    expect(askedQuestions(bank).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('tells new, always right, answered wrong and flagged apart', () => {
    expect(reviewQuestion(bank[0]!, progress)).toMatchObject({ result: 'right', wrong: 0, mastered: true })
    expect(reviewQuestion(bank[1]!, progress)).toMatchObject({ result: 'wrong', wrong: 3, mastered: false })
    expect(reviewQuestion(bank[2]!, progress)).toMatchObject({ result: 'wrong', wrong: 1 })
    expect(reviewQuestion(bank[3]!, progress)).toEqual({ question: bank[3], result: 'new', wrong: 0, mastered: false })
    // Flagged wins over what the child did; the card stays, for when the flag is taken back.
    expect(reviewQuestion(bank[4]!, progress)).toMatchObject({ result: 'flagged', card: progress.cards.e })
  })

  it('counts each filter and shows the most mistakes first among those answered wrong', () => {
    const reviews = reviewQuestions(bank, progress)
    expect(reviewCounts(reviews)).toEqual({ all: 5, wrong: 2, right: 1, new: 1, flagged: 1 })
    expect(filterReviews(reviews, 'all').map((r) => r.question.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(filterReviews(reviews, 'wrong').map((r) => r.question.id)).toEqual(['b', 'c'])
    expect(filterReviews(reviewQuestions([q('c'), q('b')], progress), 'wrong').map((r) => r.question.id)).toEqual(['b', 'c'])
    expect(filterReviews(reviews, 'flagged').map((r) => r.question.id)).toEqual(['e'])
    expect(filterReviews(reviews, 'new').map((r) => r.question.id)).toEqual(['d'])
  })
})
