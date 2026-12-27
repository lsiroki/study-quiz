import { describe, expect, it } from 'vitest'
import { seedSampleData } from '../../sample/sampleData'
import { MemoryStore } from '../../storage/MemoryStore'
import { loadChildTopics } from '../../storage/progress'
import { readRewards } from '../../storage/rewards'
import { deleteTopic } from '../../storage/topics'
import { childReport } from './report'

const now = new Date(2026, 11, 27, 12)
const today = '2026-12-27'

async function report(childId: string, change?: (store: MemoryStore) => Promise<void>) {
  const store = new MemoryStore()
  await seedSampleData(store, now)
  await change?.(store)
  return childReport(await loadChildTopics(store, childId), await readRewards(store, childId), today)
}

describe('childReport', () => {
  it('sums up Ben’s week: stars, streak, each topic and his latest quizzes', async () => {
    const ben = await report('ben')
    expect(ben.rewards.stars).toBe(24)
    expect(ben.rewards.streak).toMatchObject({ current: 6, longest: 6 })
    expect(ben.week).toEqual({ days: 6, quizzes: ben.rewards.quizzes.length, stars: 24 })
    expect(ben.topics.map((t) => t.topic.title)).toEqual(['Flüsse Europas', 'Bruchrechnen', 'Die Römer'])
    const [rivers, fractions, rome] = ben.topics
    expect(rivers).toMatchObject({ questions: 8, quizzes: 0, mastery: { fresh: 8 } })
    expect(rivers!.lastPlayed).toBeUndefined()
    expect(fractions).toMatchObject({ lastPlayed: '2026-12-26' })
    expect(rome!.mastery.mastered).toBe(6)
    expect(ben.recent).toHaveLength(8)
    expect(ben.recent[0]).toMatchObject({ day: '2026-12-26', titles: ['Bruchrechnen'] })
    expect(ben.recent.at(-1)!.finishedAt < ben.recent[0]!.finishedAt).toBe(true)
  })

  it('shows Mia with nothing played yet', async () => {
    const mia = await report('mia')
    expect(mia.rewards.stars).toBe(0)
    expect(mia.week).toEqual({ days: 0, quizzes: 0, stars: 0 })
    expect(mia.recent).toEqual([])
    expect(mia.topics.every((t) => t.quizzes === 0)).toBe(true)
  })

  it('keeps a deleted topic’s quizzes under its old title', async () => {
    const ben = await report('ben', (store) => deleteTopic(store, { id: 'Die Römer', title: 'Die Römer' }, now))
    expect(ben.topics.map((t) => t.topic.title)).toEqual(['Flüsse Europas', 'Bruchrechnen'])
    expect(ben.rewards.stars).toBe(24)
    const all = (await report('ben')).rewards.quizzes.length
    expect(ben.rewards.quizzes).toHaveLength(all)
  })
})
