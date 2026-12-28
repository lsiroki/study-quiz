import { describe, expect, it } from 'vitest'
import { topicMastery } from '../quiz/mastery'
import { seedSampleData } from '../sample/sampleData'
import { paths, type QuestionsFile } from './files'
import { MemoryStore } from './MemoryStore'
import { loadChildTopics } from './progress'
import { deleteQuestion, flagQuestion, readQuestions } from './questions'

const topic = 'Bruchrechnen'

async function seeded() {
  const store = new MemoryStore()
  await seedSampleData(store)
  return store
}

describe('reviewing a topic’s questions', () => {
  it('flags a question, which is then left out of what the child is asked, and takes the flag back', async () => {
    const store = await seeded()
    const before = await readQuestions(store, topic)
    const [first, second] = before
    await flagQuestion(store, topic, second!.id, new Date('2026-12-28T09:00:00Z'))

    const after = await readQuestions(store, topic)
    expect(after).toHaveLength(before.length)
    expect(after[1]).toEqual({ ...second, flagged: '2026-12-28T09:00:00.000Z' })
    expect(after[0]).toEqual(first)

    const [, brueche] = await loadChildTopics(store, 'ben')
    expect(brueche!.topic.id).toBe(topic)
    expect(brueche!.questions.map((q) => q.id)).not.toContain(second!.id)
    expect(brueche!.questions).toHaveLength(before.length - 1)
    expect(brueche!.flagged).toBe(1)
    expect(topicMastery(brueche!.questions, brueche!.progress).total).toBe(before.length - 1)

    await flagQuestion(store, topic, second!.id, undefined)
    expect(await readQuestions(store, topic)).toEqual(before)
    const [, again] = await loadChildTopics(store, 'ben')
    expect(again!.questions).toHaveLength(before.length)
    expect(again).not.toHaveProperty('flagged')
  })

  it('deletes a question for good and keeps the file’s other fields', async () => {
    const store = await seeded()
    const file = (await store.readJson<QuestionsFile>(paths.questions(topic)))!
    await store.writeJson(paths.questions(topic), { ...file, note: 'kept' })
    const [first, ...rest] = file.questions
    await deleteQuestion(store, topic, first!.id)
    expect(await store.readJson(paths.questions(topic))).toEqual({ version: 1, note: 'kept', questions: rest })
  })

  it('refuses to flag a question that is not there', async () => {
    const store = await seeded()
    await expect(flagQuestion(store, topic, 'q-none', new Date())).rejects.toThrow()
    await expect(flagQuestion(store, 'Kein Thema', 'q-none', new Date())).rejects.toThrow()
  })
})
