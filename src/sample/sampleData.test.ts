import { describe, expect, it } from 'vitest'
import { paths, type AppFile, type QuestionsFile } from '../storage/files'
import { MemoryStore } from '../storage/MemoryStore'
import { summarize } from '../rewards/rewards'
import { loadChildTopics } from '../storage/progress'
import { readRewards, rewardTopics } from '../storage/rewards'
import { SAMPLE_GOAL_BEN, sampleTopics, seedSampleData } from './sampleData'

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

describe('sample week', () => {
  it('gives Ben a six-day streak, two badges and his goal one star short; Mia starts fresh', async () => {
    const now = new Date('2026-12-27T09:00:00')
    const store = new MemoryStore({ now: () => now })
    await seedSampleData(store, now)
    const topics = rewardTopics(await loadChildTopics(store, 'ben'))
    const ben = summarize(await readRewards(store, 'ben'), topics, '2026-12-27')
    expect(ben).toMatchObject({
      stars: 24,
      streak: { current: 6, longest: 6, playedToday: false },
      goal: { earned: 24, missing: 1, reached: false, goal: { title: SAMPLE_GOAL_BEN, stars: 25 } },
    })
    expect(ben.badges.map((b) => b.id)).toEqual(['first-perfect', 'topic-mastered:Die Römer'])
    // "Bruchrechnen" is due again today.
    expect(topics.find((t) => t.id === 'Bruchrechnen')!.mastery).toMatchObject({ mastered: 0, learning: 6 })

    const mia = summarize(await readRewards(store, 'mia'), rewardTopics(await loadChildTopics(store, 'mia')), '2026-12-27')
    expect(mia).toMatchObject({ stars: 0, streak: { current: 0 }, badges: [], goal: { earned: 0, missing: 150 } })
  })
})
