import { describe, expect, it } from 'vitest'
import { FakeGenerator } from '../ai/FakeGenerator'
import { GeneratorError, type QuestionGenerator } from '../ai/QuestionGenerator'
import { seedSampleData } from '../sample/sampleData'
import { paths, type QuestionsFile, type TopicFile } from '../storage/files'
import { MemoryStore } from '../storage/MemoryStore'
import { generatePending, newTopicId, newUploadId, uploadMaterial, UploadFailure, type UploadStep } from './upload'

const now = new Date(2026, 11, 27, 14, 31, 5)
const page = (n: number) => ({ name: 'image.jpg', mimeType: 'image/jpeg', data: new Blob([`page ${n}`]) })

async function setup(generator: QuestionGenerator = new FakeGenerator({ now: () => now })) {
  const store = new MemoryStore({ now: () => now })
  await seedSampleData(store)
  return { store, deps: { store, generator, now: () => now, isOnline: () => true } }
}

/** A generator that fails with `code` until `fixed` is set. */
function failing(code: GeneratorError['code']) {
  const fake = new FakeGenerator({ now: () => now })
  const state = { fixed: false, readyFails: false }
  const generator: QuestionGenerator = {
    checkReady: async () => {
      if (state.readyFails) throw new GeneratorError(code)
    },
    generate: async (request, options) => {
      if (!state.fixed) throw new GeneratorError(code)
      return fake.generate(request, options)
    },
  }
  return { generator, state }
}

describe('uploadMaterial', () => {
  it('makes a new topic with its material and 30 questions, and it becomes "Heute"', async () => {
    const { store, deps } = await setup()
    const steps: UploadStep[] = []
    const result = await uploadMaterial(deps, { kind: 'new', title: 'Der Wasserkreislauf' }, [page(1), page(2)], (s) =>
      steps.push(s),
    )
    expect(result).toEqual({ topicId: 'Der Wasserkreislauf', title: 'Der Wasserkreislauf', added: 30 })

    const material = await store.listMaterial('Der Wasserkreislauf')
    expect(material.map((m) => [m.name, m.uploadId])).toEqual([
      ['01-seite.jpg', '2026-12-27-143105'],
      ['02-seite.jpg', '2026-12-27-143105'],
    ])
    const bank = await store.readJson<QuestionsFile>(paths.questions('Der Wasserkreislauf'))
    expect(bank!.questions).toHaveLength(30)
    expect(bank!.questions.every((q) => q.upload === '2026-12-27-143105')).toBe(true)
    const topic = await store.readJson<TopicFile>(paths.topic('Der Wasserkreislauf'))
    expect(topic).not.toHaveProperty('pending')
    expect((await store.listTopics())[0]!.id).toBe('Der Wasserkreislauf')

    expect(steps).toEqual([
      { step: 'saving', done: 0, total: 2 },
      { step: 'saving', done: 1, total: 2 },
      { step: 'saving', done: 2, total: 2 },
      { step: 'generating', part: 1, parts: 1 },
      { step: 'storing' },
    ])
  })

  it('adds material to a topic: the questions are appended and it becomes "Heute"', async () => {
    const { store, deps } = await setup()
    const before = (await store.readJson<QuestionsFile>(paths.questions('Die Römer')))!.questions
    const result = await uploadMaterial(deps, { kind: 'existing', topicId: 'Die Römer' }, [page(1)])
    expect(result.added).toBe(30)
    const after = (await store.readJson<QuestionsFile>(paths.questions('Die Römer')))!.questions
    expect(after.slice(0, before.length)).toEqual(before)
    expect(after).toHaveLength(before.length + 30)
    expect(new Set(after.map((q) => q.id)).size).toBe(after.length)
    expect((await store.listTopics())[0]!.id).toBe('Die Römer')
  })

  it('fails before saving anything without a key or a network', async () => {
    const { generator, state } = failing('no-key')
    state.readyFails = true
    const { store, deps } = await setup(generator)
    const failure = await uploadMaterial(deps, { kind: 'new', title: 'Vulkane' }, [page(1)]).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(UploadFailure)
    expect(failure).toMatchObject({ code: 'no-key', saved: false })
    const offline = await uploadMaterial({ ...deps, isOnline: () => false }, { kind: 'new', title: 'Vulkane' }, [page(1)]).catch(
      (e: unknown) => e,
    )
    expect(offline).toMatchObject({ code: 'network', saved: false })
    expect((await store.listTopics()).map((t) => t.id)).not.toContain('Vulkane')
  })

  it('keeps the material when generating fails, and makes the questions on a retry', async () => {
    const { generator, state } = failing('quota')
    const { store, deps } = await setup(generator)
    const failure = await uploadMaterial(deps, { kind: 'new', title: 'Vulkane' }, [page(1), page(2)]).catch((e: unknown) => e)
    expect(failure).toMatchObject({ code: 'quota', saved: true, topicId: 'Vulkane' })
    const [today] = await store.listTopics()
    expect(today).toMatchObject({ id: 'Vulkane', pending: ['2026-12-27-143105'] })
    expect(await store.listMaterial('Vulkane')).toHaveLength(2)

    // Still failing: nothing changes.
    await expect(generatePending(deps, 'Vulkane')).rejects.toMatchObject({ code: 'quota', saved: true })
    state.fixed = true
    const steps: UploadStep[] = []
    expect(await generatePending(deps, 'Vulkane', (s) => steps.push(s))).toEqual({ topicId: 'Vulkane', title: 'Vulkane', added: 30 })
    expect(steps[0]).toEqual({ step: 'reading' })
    expect((await store.readJson<QuestionsFile>(paths.questions('Vulkane')))!.questions).toHaveLength(30)
    expect((await store.listTopics())[0]).not.toHaveProperty('pending')
  })

  it('takes away what a failed save left of a new topic', async () => {
    const { store, deps } = await setup()
    const broken = Object.assign(Object.create(store) as MemoryStore, {
      uploadMaterial: async () => {
        throw new Error('Drive down')
      },
    })
    const failure = await uploadMaterial({ ...deps, store: broken }, { kind: 'new', title: 'Vulkane' }, [page(1)]).catch(
      (e: unknown) => e,
    )
    expect(failure).toMatchObject({ code: 'failed', saved: false })
    expect((await store.listTopics()).map((t) => t.id)).not.toContain('Vulkane')
  })
})

describe('newTopicId', () => {
  it('is the title, made unique and without slashes', () => {
    expect(newTopicId('Brüche', ['Die Römer'])).toBe('Brüche')
    expect(newTopicId('Brüche', ['brüche', 'Brüche (2)'])).toBe('Brüche (3)')
    expect(newTopicId('Plus/Minus', [])).toBe('Plus-Minus')
    expect(newTopicId('settings', [])).toBe('settings (2)')
  })
})

describe('newUploadId', () => {
  it('is the local time, readable in Drive', () => {
    expect(newUploadId(now)).toBe('2026-12-27-143105')
  })
})
