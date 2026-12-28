import { describe, expect, it } from 'vitest'
import { FakeGenerator } from '../ai/FakeGenerator'
import { GeneratorError, type GenerateRequest, type QuestionGenerator } from '../ai/QuestionGenerator'
import { addDays, toDay } from '../quiz/day'
import type { CardState } from '../quiz/leitner'
import { seedSampleData } from '../sample/sampleData'
import { SCHEMA_VERSION, paths, type ProgressFile, type QuestionsFile, type TopicFile } from '../storage/files'
import { MemoryStore } from '../storage/MemoryStore'
import { autoTopUp, memoryTopUpPause, runAutoTopUp, topUpTopic, type AutoTopUpDeps } from './topUp'
import { UploadFailure } from './upload'

const now = new Date(2026, 11, 27, 14, 31, 5)
const today = toDay(now)

/** A generator that records its requests, fails with `fail` while set, and makes practice questions. */
function recording() {
  const fake = new FakeGenerator({ now: () => clock.now })
  const state: { fail?: GeneratorError['code']; requests: GenerateRequest[]; extra: (r: GenerateRequest) => GenerateRequest['existing'] } = {
    requests: [],
    extra: () => [],
  }
  const generator: QuestionGenerator = {
    checkReady: async () => {},
    generate: async (request, options) => {
      state.requests.push(request)
      if (state.fail) throw new GeneratorError(state.fail)
      return [...(state.extra(request) ?? []), ...(await fake.generate(request, options))]
    },
  }
  return { generator, state }
}

const clock = { now }

async function setup() {
  clock.now = now
  const store = new MemoryStore({ now: () => clock.now })
  await seedSampleData(store, now)
  const { generator, state } = recording()
  const deps: AutoTopUpDeps = { store, generator, now: () => clock.now, isOnline: () => true, pause: memoryTopUpPause() }
  return { store, deps, state }
}

const mastered = (): CardState => ({
  box: 4, due: addDays(today, 3), seen: 3, correct: 3, lastAnswered: now.toISOString(), lastCorrect: true, introduced: addDays(today, -8),
})

/** Mia has mastered every question of the topic, starting `daysAgo` days ago. */
async function masteredBy(store: MemoryStore, topicId: string, daysAgo: number) {
  const bank = (await store.readJson<QuestionsFile>(paths.questions(topicId)))!.questions
  const file: ProgressFile = {
    version: SCHEMA_VERSION,
    started: addDays(today, -daysAgo),
    cards: Object.fromEntries(bank.map((q) => [q.id, mastered()])),
    history: [],
  }
  await store.writeJson(paths.progress(topicId, 'mia'), file)
}

const bankOf = async (store: MemoryStore, topicId: string) =>
  (await store.readJson<QuestionsFile>(paths.questions(topicId)))!.questions

describe('topUpTopic', () => {
  it('appends about 30 new questions from all the topic’s material, telling Gemini the bank', async () => {
    const { store, deps, state } = await setup()
    const before = await bankOf(store, 'Die Römer')
    const heute = (await store.listTopics())[0]!.id
    const result = await topUpTopic(deps, 'Die Römer')
    expect(result).toEqual({ topicId: 'Die Römer', title: 'Die Römer', added: 30 })

    const [request] = state.requests
    expect(request).toMatchObject({ topicTitle: 'Die Römer', topUp: true, count: 30, uploadId: 'topup-2026-12-27-143105' })
    expect(request!.existing).toEqual(before)
    expect(request!.material.map((m) => m.name)).toEqual(['01-seite.svg'])

    const after = await bankOf(store, 'Die Römer')
    expect(after.slice(0, before.length)).toEqual(before)
    expect(after).toHaveLength(before.length + 30)
    // A top-up does not make the topic "Heute".
    expect((await store.listTopics())[0]!.id).toBe(heute)
  })

  it('drops new questions that repeat one of the bank', async () => {
    const { store, deps, state } = await setup()
    const before = await bankOf(store, 'Die Römer')
    state.extra = (request) => [
      { ...before[0]!, id: 'q-repeat-1', upload: request.uploadId },
      { ...before[1]!, id: 'q-repeat-2', prompt: `${before[1]!.prompt} `, upload: request.uploadId },
    ]
    expect((await topUpTopic(deps, 'Die Römer')).added).toBe(30)
    const ids = (await bankOf(store, 'Die Römer')).map((q) => q.id)
    expect(ids).not.toContain('q-repeat-1')
    expect(ids).not.toContain('q-repeat-2')
  })

  it('fails with no-material for a topic without saved material', async () => {
    const { store, deps } = await setup()
    const topic: TopicFile = { version: SCHEMA_VERSION, title: 'Leer', createdAt: now.toISOString() }
    await store.writeJson(paths.topic('Leer'), topic)
    const failure = await topUpTopic(deps, 'Leer').catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(UploadFailure)
    expect(failure).toMatchObject({ code: 'no-material', topicId: 'Leer' })
  })

  it('fails with network offline, before asking anything', async () => {
    const { deps, state } = await setup()
    await expect(topUpTopic({ ...deps, isOnline: () => false }, 'Die Römer')).rejects.toMatchObject({ code: 'network' })
    expect(state.requests).toHaveLength(0)
  })
})

describe('autoTopUp', () => {
  it('tops up a topic once the child’s week on it is over and little is left to master', async () => {
    const { store, deps } = await setup()
    await masteredBy(store, 'Die Römer', 6)
    expect((await autoTopUp(deps, 'mia')).added).toEqual([])

    await masteredBy(store, 'Die Römer', 7)
    const run = await autoTopUp(deps, 'mia')
    expect(run.added).toEqual([{ topicId: 'Die Römer', title: 'Die Römer', added: 30 }])
    // Not for another child, and not again: the new questions have their week now.
    expect((await autoTopUp(deps, 'ben')).added).toEqual([])
    expect((await autoTopUp(deps, 'mia')).added).toEqual([])
  })

  it('leaves out the questions the parent flagged as wrong when it decides', async () => {
    const { store, deps, state } = await setup()
    await masteredBy(store, 'Die Römer', 7)
    // A question added today would give the topic a week of its own, were it not flagged.
    const bank = await bankOf(store, 'Die Römer')
    const flagged = { ...bank[0]!, id: 'q-flagged', prompt: 'Rom liegt am Meer.', createdAt: now.toISOString(), flagged: now.toISOString() }
    await store.writeJson(paths.questions('Die Römer'), { version: SCHEMA_VERSION, questions: [...bank, flagged] })
    // Gemini is still told about it, and a repeat of it is dropped.
    state.extra = (request) => [{ ...bank[0]!, id: 'q-again', prompt: flagged.prompt, upload: request.uploadId }]
    expect((await autoTopUp(deps, 'mia')).added).toEqual([{ topicId: 'Die Römer', title: 'Die Römer', added: 30 }])
    expect(state.requests[0]!.existing).toContainEqual(flagged)
    expect((await bankOf(store, 'Die Römer')).map((q) => q.id)).not.toContain('q-again')
  })

  it('leaves topics still waiting for an upload’s questions to that', async () => {
    const { store, deps } = await setup()
    await masteredBy(store, 'Die Römer', 8)
    const topic = (await store.readJson<TopicFile>(paths.topic('Die Römer')))!
    await store.writeJson(paths.topic('Die Römer'), { ...topic, pending: ['2026-12-27-120000'] })
    expect((await autoTopUp(deps, 'mia')).added).toEqual([])
  })

  it('pauses quietly when the quota is used up, and tries again two hours later', async () => {
    const { store, deps, state } = await setup()
    await masteredBy(store, 'Die Römer', 8)
    await masteredBy(store, 'Bruchrechnen', 8)
    state.fail = 'quota'
    const run = await autoTopUp(deps, 'mia')
    expect(run.added).toEqual([])
    expect(run.paused).toEqual({ reason: 'quota', until: new Date(now.getTime() + 2 * 3600_000).toISOString() })
    // The quota is the key's: the other topic is not tried.
    expect(state.requests).toHaveLength(1)

    state.fail = undefined
    clock.now = new Date(now.getTime() + 3600_000)
    expect(await autoTopUp(deps, 'mia')).toMatchObject({ added: [], paused: { reason: 'quota' } })
    expect(state.requests).toHaveLength(1)

    clock.now = new Date(now.getTime() + 2 * 3600_000 + 1000)
    const later = await autoTopUp(deps, 'mia')
    expect(later.added.map((a) => a.topicId).sort()).toEqual(['Bruchrechnen', 'Die Römer'])
    expect(later.paused).toBeUndefined()
    expect(deps.pause.get()).toBeUndefined()
  })

  it('skips a topic without material and goes on with the next', async () => {
    const { store, deps } = await setup()
    await masteredBy(store, 'Die Römer', 8)
    await masteredBy(store, 'Bruchrechnen', 8)
    await store.delete('Die Römer/material')
    const run = await autoTopUp(deps, 'mia')
    expect(run.added.map((a) => a.topicId)).toEqual(['Bruchrechnen'])
    expect(run.paused).toBeUndefined()
  })

  it('does nothing offline or without a key', async () => {
    const { store, deps, state } = await setup()
    await masteredBy(store, 'Die Römer', 8)
    expect((await autoTopUp({ ...deps, isOnline: () => false }, 'mia')).added).toEqual([])
    const noKey: QuestionGenerator = {
      checkReady: async () => {
        throw new GeneratorError('no-key')
      },
      generate: deps.generator.generate,
    }
    expect((await autoTopUp({ ...deps, generator: noKey }, 'mia')).added).toEqual([])
    expect(state.requests).toHaveLength(0)
    expect(deps.pause.get()).toBeUndefined()
  })
})

describe('runAutoTopUp', () => {
  it('runs once at a time: a call during a run gets that run', async () => {
    const { store, deps, state } = await setup()
    await masteredBy(store, 'Die Römer', 8)
    const first = runAutoTopUp(deps, 'mia')
    const second = runAutoTopUp(deps, 'mia')
    expect(second).toBe(first)
    expect((await first).added).toHaveLength(1)
    expect(state.requests).toHaveLength(1)
    // Once it is over, the next call starts a new run.
    expect(runAutoTopUp(deps, 'mia')).not.toBe(first)
  })
})
