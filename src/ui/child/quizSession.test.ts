import { describe, expect, it } from 'vitest'
import { sampleTopics } from '../../sample/sampleData'
import { SCHEMA_VERSION, paths, type ProgressFile } from '../../storage/files'
import { MemoryStore } from '../../storage/MemoryStore'
import { readProgress } from '../../storage/progress'
import { QuizSession, type QuizSpec } from './quizSession'

const [rivers, fractions] = sampleTopics as [(typeof sampleTopics)[0], (typeof sampleTopics)[0]]
const now = () => new Date('2026-12-27T10:00:00')
const empty = (): ProgressFile => ({ version: SCHEMA_VERSION, cards: {}, history: [] })

describe('QuizSession', () => {
  it('saves each answer at once and counts the round when finished', async () => {
    const store = new MemoryStore()
    const items = rivers.questions.slice(0, 2).map((question) => ({ topicId: rivers.id, question }))
    const quiz: QuizSpec = { kind: 'daily', topicId: rivers.id, title: 'Flüsse Europas', round: 1, of: 3, items }
    const session = new QuizSession(store, 'mia', quiz, new Map([[rivers.id, empty()]]), now)

    expect(session.answer(items[0]!, 1)).toBe(true) // Donau
    expect(session.answer(items[1]!, false)).toBe(false) // the Rhine does flow into the North Sea
    const result = await session.finish()

    expect(result).toMatchObject({ asked: 2, correct: 1, stars: 1, saveFailed: false })
    expect(result.missed.map((item) => item.question.id)).toEqual(['q-fluesse-2'])
    const file = await readProgress(store, rivers.id, 'mia')
    expect(file.started).toBe('2026-12-27')
    expect(file.cards['q-fluesse-1']).toMatchObject({ box: 2, due: '2026-12-28' })
    expect(file.cards['q-fluesse-2']).toMatchObject({ box: 1, due: '2026-12-27' })
    expect(file.history).toEqual([
      expect.objectContaining({ kind: 'daily', day: '2026-12-27', asked: 2, correct: 1, stars: 1, id: result.id }),
    ])
  })

  it('keeps the answers of a quiz stopped halfway, without counting a round', async () => {
    const store = new MemoryStore()
    const items = rivers.questions.slice(0, 2).map((question) => ({ topicId: rivers.id, question }))
    const quiz: QuizSpec = { kind: 'daily', topicId: rivers.id, title: 'Flüsse Europas', round: 1, of: 3, items }
    const session = new QuizSession(store, 'mia', quiz, new Map([[rivers.id, empty()]]), now)
    session.answer(items[0]!, 1)
    await new Promise((resolve) => setTimeout(resolve, 0))
    const file = await store.readJson<ProgressFile>(paths.progress(rivers.id, 'mia'))
    expect(Object.keys(file!.cards)).toEqual(['q-fluesse-1'])
    expect(file!.history).toEqual([])
  })

  it('records a mixed review in each topic it asked from, under one id', async () => {
    const store = new MemoryStore()
    const items = [
      { topicId: rivers.id, question: rivers.questions[0]! },
      { topicId: fractions.id, question: fractions.questions[0]! },
    ]
    const files = new Map([[rivers.id, empty()], [fractions.id, empty()]])
    const session = new QuizSession(store, 'ben', { kind: 'mixed', items }, files, now)
    session.answer(items[0]!, 1)
    session.answer(items[1]!, 0)
    await session.finish()
    const [a, b] = await Promise.all([readProgress(store, rivers.id, 'ben'), readProgress(store, fractions.id, 'ben')])
    expect(a.history[0]).toMatchObject({ kind: 'mixed', asked: 1, correct: 1 })
    expect(b.history[0]).toMatchObject({ kind: 'mixed', asked: 1, correct: 0 })
    expect(a.history[0]!.id).toBe(b.history[0]!.id)
  })

  it('reports a failed write', async () => {
    const store = new MemoryStore()
    store.writeJson = () => Promise.reject(new Error('offline'))
    const items = [{ topicId: rivers.id, question: rivers.questions[0]! }]
    const session = new QuizSession(store, 'mia', { kind: 'mixed', items }, new Map([[rivers.id, empty()]]), now)
    session.answer(items[0]!, 1)
    const original = console.error
    console.error = () => {}
    const result = await session.finish()
    console.error = original
    expect(result.saveFailed).toBe(true)
  })
})
