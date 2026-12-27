import { describe, expect, it } from 'vitest'
import { paths, type AppFile, type QuestionsFile } from '../storage/files'
import { MemoryStore } from '../storage/MemoryStore'
import { sampleTopics, seedSampleData } from './sampleData'

describe('sample data', () => {
  it('seeds two children and three topics, the newest first', async () => {
    const store = new MemoryStore()
    await seedSampleData(store)
    const app = await store.readJson<AppFile>(paths.app)
    expect(app?.children.map((c) => c.name)).toEqual(['Mia', 'Ben'])
    expect((await store.listTopics()).map((t) => t.title)).toEqual(['Flüsse Europas', 'Bruchrechnen', 'Die Römer'])
    const questions = await store.readJson<QuestionsFile>(paths.questions('Flüsse Europas'))
    expect(questions?.questions.length).toBeGreaterThan(5)
  })

  it('has well-formed questions with unique ids', () => {
    const all = sampleTopics.flatMap((t) => t.questions)
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length)
    for (const q of all) {
      expect(q.prompt.trim()).not.toBe('')
      expect(q.explanation.trim()).not.toBe('')
      if (q.type === 'mc') expect(q.choices[q.answer]).toBeDefined()
      if (q.type === 'fill') expect(q.accepted.length).toBeGreaterThan(0)
      if (q.type === 'match') expect(q.pairs.length).toBeGreaterThanOrEqual(2)
      if (q.type === 'order') expect(q.items.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('covers every question type in every topic', () => {
    for (const topic of sampleTopics) {
      const types = new Set(topic.questions.map((q) => q.type))
      expect(types.size, topic.id).toBeGreaterThanOrEqual(4)
    }
  })
})
