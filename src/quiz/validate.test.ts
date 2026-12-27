import { describe, expect, it } from 'vitest'
import { FakeGenerator } from '../ai/FakeGenerator'
import { sampleTopics } from '../sample/sampleData'
import { validateQuestions } from './validate'

const now = new Date('2026-12-27T10:00:00Z')
const base = { prompt: 'Welcher Fluss fließt durch Budapest?', difficulty: 1, explanation: 'Die Donau.' }

const one = (raw: Record<string, unknown>) => validateQuestions([{ id: 'q-1', ...base, ...raw }], { now })

describe('validateQuestions', () => {
  it('keeps every sample question unchanged', () => {
    for (const topic of sampleTopics) {
      const result = validateQuestions(topic.questions, { now })
      expect(result.dropped, topic.id).toEqual([])
      expect(result.questions).toEqual(topic.questions)
    }
  })

  it("keeps the FakeGenerator's questions", async () => {
    const generated = await new FakeGenerator({ now: () => now }).generate({
      topicTitle: 'Test', uploadId: 'u-1', material: [], count: 20,
    })
    expect(validateQuestions(generated, { now }).questions).toHaveLength(20)
  })

  it('gives nothing for input that is not a list', () => {
    expect(validateQuestions({ questions: [] })).toEqual({ questions: [], dropped: [] })
    expect(validateQuestions(undefined)).toEqual({ questions: [], dropped: [] })
  })

  it('drops broken questions with a reason and keeps the rest', () => {
    const result = validateQuestions(
      [
        'not a question',
        { ...base, type: 'tf', answer: true },
        { id: 'q-1', ...base, type: 'tf', answer: true },
        { id: 'q-1', ...base, type: 'tf', answer: false },
        { id: 'q-2', ...base, type: 'essay' },
        { id: 'q-3', ...base, prompt: '  ', type: 'tf', answer: true },
      ],
      { now },
    )
    expect(result.questions.map((q) => q.id)).toEqual(['q-1'])
    expect(result.dropped).toEqual([
      { index: 0, reason: 'not-an-object' },
      { index: 1, reason: 'missing-id' },
      { index: 3, id: 'q-1', reason: 'duplicate-id' },
      { index: 4, id: 'q-2', reason: 'unknown-type' },
      { index: 5, id: 'q-3', reason: 'missing-prompt' },
    ])
  })

  it('drops a question reusing an id the topic has already', () => {
    const result = validateQuestions([{ id: 'q-1', ...base, type: 'tf', answer: true }], {
      now, existingIds: ['q-1'],
    })
    expect(result.dropped).toEqual([{ index: 0, id: 'q-1', reason: 'duplicate-id' }])
  })

  it('cleans up metadata: trims, defaults and leaves out unknown fields', () => {
    const { questions } = validateQuestions(
      [{ id: ' q-1 ', type: 'tf', prompt: '  Die Elbe fließt durch Hamburg. ', answer: 'true', extra: 1, difficulty: '7' }],
      { now },
    )
    expect(questions).toEqual([
      {
        id: 'q-1', type: 'tf', prompt: 'Die Elbe fließt durch Hamburg.', answer: true,
        difficulty: 2, explanation: '', createdAt: now.toISOString(),
      },
    ])
  })

  it('keeps source and upload when given', () => {
    const { questions } = one({ type: 'tf', answer: false, source: 'Seite 2', upload: 'u-1', difficulty: 3 })
    expect(questions[0]).toMatchObject({ source: 'Seite 2', upload: 'u-1', difficulty: 3 })
  })

  describe('multiple choice', () => {
    it('needs two or more distinct choices', () => {
      expect(one({ type: 'mc', choices: ['Donau'], answer: 0 }).dropped[0]?.reason).toBe('bad-choices')
      expect(one({ type: 'mc', choices: ['Donau', 'donau.'], answer: 0 }).dropped[0]?.reason).toBe('bad-choices')
      expect(one({ type: 'mc', choices: ['Donau', ''], answer: 0 }).dropped[0]?.reason).toBe('bad-choices')
      expect(one({ type: 'mc', choices: 'Donau', answer: 0 }).dropped[0]?.reason).toBe('bad-choices')
    })

    it('needs the answer to be the index of a choice', () => {
      for (const answer of [3, -1, 1.5, '1', undefined]) {
        expect(one({ type: 'mc', choices: ['Rhein', 'Donau', 'Elbe'], answer }).dropped[0]?.reason).toBe('bad-answer')
      }
      expect(one({ type: 'mc', choices: ['Rhein', 'Donau', 'Elbe'], answer: 2 }).questions).toHaveLength(1)
    })
  })

  it('true/false needs a boolean answer', () => {
    expect(one({ type: 'tf', answer: 'ja' }).dropped[0]?.reason).toBe('bad-answer')
    expect(one({ type: 'tf' }).dropped[0]?.reason).toBe('bad-answer')
    expect(one({ type: 'tf', answer: 'false' }).questions[0]).toMatchObject({ answer: false })
  })

  describe('fill-in', () => {
    it('needs at least one accepted answer', () => {
      expect(one({ type: 'fill', accepted: [] }).dropped[0]?.reason).toBe('bad-accepted')
      expect(one({ type: 'fill', accepted: ['...'] }).dropped[0]?.reason).toBe('bad-accepted')
      expect(one({ type: 'fill' }).dropped[0]?.reason).toBe('bad-accepted')
    })

    it('takes a single answer string, and drops accepted answers that compare the same', () => {
      expect(one({ type: 'fill', answer: 'Donau' }).questions[0]).toMatchObject({ accepted: ['Donau'] })
      expect(one({ type: 'fill', accepted: ['Straße', 'strasse', ' Weg '] }).questions[0]).toMatchObject({
        accepted: ['Straße', 'Weg'],
      })
    })
  })

  it('matching needs two or more complete pairs with distinct sides', () => {
    const pairs = [{ left: 'Seine', right: 'Paris' }, { left: 'Themse', right: 'London' }]
    expect(one({ type: 'match', pairs }).questions).toHaveLength(1)
    expect(one({ type: 'match', pairs: pairs.slice(0, 1) }).dropped[0]?.reason).toBe('bad-pairs')
    expect(one({ type: 'match', pairs: [...pairs, { left: 'Moldau' }] }).dropped[0]?.reason).toBe('bad-pairs')
    expect(one({ type: 'match', pairs: [...pairs, { left: 'Seine', right: 'Rouen' }] }).dropped[0]?.reason).toBe('bad-pairs')
    expect(one({ type: 'match', pairs: [...pairs, { left: 'Marne', right: 'Paris' }] }).dropped[0]?.reason).toBe('bad-pairs')
    expect(one({ type: 'match', pairs: [...pairs, null] }).dropped[0]?.reason).toBe('bad-pairs')
  })

  it('ordering needs two or more distinct items', () => {
    expect(one({ type: 'order', items: ['Wolga', 'Donau'] }).questions).toHaveLength(1)
    expect(one({ type: 'order', items: ['Wolga'] }).dropped[0]?.reason).toBe('bad-items')
    expect(one({ type: 'order', items: ['Wolga', 'wolga'] }).dropped[0]?.reason).toBe('bad-items')
    expect(one({ type: 'order', items: ['Wolga', 3] }).dropped[0]?.reason).toBe('bad-items')
  })
})
