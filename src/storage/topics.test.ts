import { describe, expect, it } from 'vitest'
import { summarize } from '../rewards/rewards'
import { sampleTopics, seedSampleData } from '../sample/sampleData'
import { paths, type TopicFile } from './files'
import { loadChildTopics, readProgress } from './progress'
import { MemoryStore } from './MemoryStore'
import { readRewards, rewardTopics } from './rewards'
import { deleteTopic, makeToday, renameTopic, sortTopics, topicTitle } from './topics'
import { OfflineError, type Store } from './Store'
import { localKeyCopy, readGeminiKey, removeGeminiKey, writeGeminiKey, maskKey } from './geminiKey'

const now = new Date('2026-12-27T12:00:00.000Z')

async function seeded() {
  const store = new MemoryStore()
  await seedSampleData(store, now)
  return store
}

const titles = async (store: MemoryStore) => (await store.listTopics()).map((t) => t.title)

describe('sortTopics', () => {
  const topic = (id: string, createdAt: string, todayAt?: string) => ({ id, title: id, createdAt, ...(todayAt ? { todayAt } : {}) })

  it('puts the newest first when none was made "Heute"', () => {
    expect(sortTopics([topic('a', '2026-01-01'), topic('c', '2026-03-01'), topic('b', '2026-02-01')]).map((t) => t.id)).toEqual(['c', 'b', 'a'])
  })

  it('puts the topic made "Heute" first, the others newest first', () => {
    const sorted = sortTopics([topic('a', '2026-01-01', '2026-04-01'), topic('c', '2026-03-01'), topic('b', '2026-02-01')])
    expect(sorted.map((t) => t.id)).toEqual(['a', 'c', 'b'])
  })

  it('lets a topic created after the choice become "Heute"', () => {
    const sorted = sortTopics([topic('a', '2026-01-01', '2026-04-01'), topic('new', '2026-05-01'), topic('b', '2026-02-01')])
    expect(sorted.map((t) => t.id)).toEqual(['new', 'b', 'a'])
  })
})

describe('topic management', () => {
  it('makes an older topic "Heute"', async () => {
    const store = await seeded()
    expect(await titles(store)).toEqual(['Flüsse Europas', 'Bruchrechnen', 'Die Römer'])
    await makeToday(store, 'Die Römer', now)
    expect(await titles(store)).toEqual(['Die Römer', 'Flüsse Europas', 'Bruchrechnen'])
  })

  it('renames a topic, keeping its id and the child’s progress', async () => {
    const store = await seeded()
    await renameTopic(store, 'Die Römer', 'Das alte Rom')
    const topics = await loadChildTopics(store, 'ben')
    const rome = topics.find((t) => t.topic.id === 'Die Römer')!
    expect(rome.topic.title).toBe('Das alte Rom')
    expect(rome.progress.history.length).toBeGreaterThan(0)
    expect((await store.readJson<TopicFile>(paths.topic('Die Römer')))!.createdAt).toBe(sampleTopics[2]!.topic.createdAt)
  })

  it('checks a title the parent enters', () => {
    expect(topicTitle('  Das   alte Rom ')).toBe('Das alte Rom')
    expect(topicTitle('   ')).toBeUndefined()
    expect(topicTitle('x'.repeat(61))).toBeUndefined()
  })

  it('deletes a topic with everything in it, but keeps the stars and streak it earned', async () => {
    const store = await seeded()
    const before = summarize(await readRewards(store, 'ben'), rewardTopics(await loadChildTopics(store, 'ben')), '2026-12-27')
    await store.uploadMaterial('Die Römer', 'u-1', [{ name: 'p1.jpg', mimeType: 'image/jpeg', data: new Blob(['x']) }])

    await deleteTopic(store, { id: 'Die Römer', title: 'Die Römer' }, now)

    expect(await titles(store)).toEqual(['Flüsse Europas', 'Bruchrechnen'])
    expect(await store.readJson(paths.questions('Die Römer'))).toBeUndefined()
    expect((await readProgress(store, 'Die Römer', 'ben')).history).toEqual([])
    expect(await store.listMaterial('Die Römer')).toEqual([])
    const rewards = await readRewards(store, 'ben')
    expect(rewards.deletedTopics).toEqual([expect.objectContaining({ topicId: 'Die Römer', title: 'Die Römer', deletedAt: now.toISOString() })])
    expect(rewards.badges.map((b) => b.id)).toContain('topic-mastered:Die Römer')
    const after = summarize(rewards, rewardTopics(await loadChildTopics(store, 'ben')), '2026-12-27')
    expect(after.stars).toBe(before.stars)
    expect(after.streak).toEqual(before.streak)
    expect(after.goal).toEqual(before.goal)
    // Mia never played it: her rewards file gets nothing.
    expect((await readRewards(store, 'mia')).deletedTopics).toBeUndefined()
  })
})

describe('Gemini key', () => {
  it('is written to, read from and removed from the settings file', async () => {
    const store = new MemoryStore()
    expect(await readGeminiKey(store)).toBeUndefined()
    await writeGeminiKey(store, '  AIzaSyExample1234 ')
    expect(await store.readJson(paths.geminiKey)).toEqual({ version: 1, key: 'AIzaSyExample1234' })
    expect(await readGeminiKey(store)).toBe('AIzaSyExample1234')
    expect(maskKey('AIzaSyExample1234')).toBe('…1234')
    await removeGeminiKey(store)
    expect(await readGeminiKey(store)).toBeUndefined()
  })

  it('keeps a copy on the device, one per account, which answers when Drive cannot', async () => {
    const store = new MemoryStore()
    const map = new Map<string, string>()
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) }
    const mia = localKeyCopy('mia@example.com', storage)
    await writeGeminiKey(store, 'AIzaMia', mia)
    expect(mia.get()).toBe('AIzaMia')
    expect(localKeyCopy('ben@example.com', storage).get()).toBeUndefined()

    const offline = { readJson: () => Promise.reject(new OfflineError()) } as unknown as Store
    expect(await readGeminiKey(offline, mia)).toBe('AIzaMia')
    await expect(readGeminiKey(offline, localKeyCopy('ben@example.com', storage))).rejects.toBeInstanceOf(OfflineError)

    // Removed on another device: the copy goes too once Drive says so.
    await store.delete(paths.geminiKey)
    expect(await readGeminiKey(store, mia)).toBeUndefined()
    expect(mia.get()).toBeUndefined()
    await writeGeminiKey(store, 'AIzaNeu', mia)
    await removeGeminiKey(store, mia)
    expect(mia.get()).toBeUndefined()
  })
})
