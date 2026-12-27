import { describe, expect, it } from 'vitest'
import { seedSampleData } from '../sample/sampleData'
import { paths } from './files'
import { MemoryStore } from './MemoryStore'
import { loadChildTopics, readProgress, toDeck } from './progress'

describe('progress files', () => {
  it('gives a fresh file for a topic the child has not started', async () => {
    expect(await readProgress(new MemoryStore(), 'Flüsse Europas', 'mia')).toEqual({ version: 1, cards: {}, history: [] })
  })

  it('fills in the history for a file written before it existed', async () => {
    const store = new MemoryStore()
    await store.writeJson(paths.progress('Thema', 'mia'), { version: 1, started: '2026-12-20', cards: {} })
    expect(await readProgress(store, 'Thema', 'mia')).toEqual({ version: 1, started: '2026-12-20', cards: {}, history: [] })
  })

  it('loads every topic with its questions and the child’s progress, newest first', async () => {
    const store = new MemoryStore()
    await seedSampleData(store)
    const topics = await loadChildTopics(store, 'mia')
    expect(topics.map((t) => t.topic.title)).toEqual(['Flüsse Europas', 'Bruchrechnen', 'Die Römer'])
    expect(topics[0]!.questions).toHaveLength(8)
    expect(toDeck(topics[0]!)).toEqual({ topicId: 'Flüsse Europas', questions: topics[0]!.questions, progress: { cards: {} } })
  })
})
