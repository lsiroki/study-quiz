import { describe, expect, it } from 'vitest'
import { MemoryStore } from './MemoryStore'
import { NotFoundError } from './Store'
import { storeContract } from './storeContract'

storeContract('MemoryStore', () => new MemoryStore())

describe('MemoryStore', () => {
  it('reads back what was written, as a fresh copy', async () => {
    const store = new MemoryStore()
    const value = { version: 1, list: [1, 2] }
    await store.writeJson('Thema/questions.json', value)
    const read = await store.readJson<typeof value>('Thema/questions.json')
    expect(read).toEqual(value)
    read!.list.push(3)
    expect(await store.readJson('Thema/questions.json')).toEqual(value)
  })

  it('returns undefined for a missing file', async () => {
    expect(await new MemoryStore().readJson('nope.json')).toBeUndefined()
  })

  it('treats redundant slashes as the same path', async () => {
    const store = new MemoryStore()
    await store.writeJson('/a//b.json', 1)
    expect(await store.readJson('a/b.json')).toBe(1)
  })

  it('lists topics newest first', async () => {
    const store = new MemoryStore()
    await store.writeJson('Alt/topic.json', { version: 1, title: 'Alt', createdAt: '2026-01-01T00:00:00Z' })
    await store.writeJson('Neu/topic.json', { version: 1, title: 'Neu', createdAt: '2026-02-01T00:00:00Z' })
    await store.writeJson('Neu/questions.json', { version: 1, questions: [] })
    await store.writeJson('app.json', { version: 1, children: [] })
    expect((await store.listTopics()).map((t) => t.id)).toEqual(['Neu', 'Alt'])
  })

  it('stores, lists and reads material per topic', async () => {
    const store = new MemoryStore({ now: () => new Date('2026-03-01T10:00:00Z') })
    const [page] = await store.uploadMaterial('Thema', 'u1', [
      { name: 'seite1.jpg', mimeType: 'image/jpeg', data: new Blob(['abc']) },
    ])
    await store.uploadMaterial('Anderes', 'u2', [
      { name: 'x.pdf', mimeType: 'application/pdf', data: new Blob(['x']) },
    ])
    expect(page).toMatchObject({ name: 'seite1.jpg', size: 3, uploadId: 'u1', createdAt: '2026-03-01T10:00:00.000Z' })
    expect(await store.listMaterial('Thema')).toEqual([page])
    expect(await (await store.readMaterial('Thema', page!.id)).text()).toBe('abc')
    await expect(store.readMaterial('Anderes', page!.id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('deletes a topic with its files and material', async () => {
    const store = new MemoryStore()
    await store.writeJson('Thema/topic.json', { version: 1, title: 'Thema', createdAt: '2026-01-01' })
    await store.writeJson('Thema/questions.json', { version: 1, questions: [] })
    await store.writeJson('Themen.json', 1)
    await store.uploadMaterial('Thema', 'u1', [{ name: 'a', mimeType: 'image/jpeg', data: new Blob(['a']) }])
    await store.delete('Thema')
    expect(await store.listTopics()).toEqual([])
    expect(await store.readJson('Thema/questions.json')).toBeUndefined()
    expect(await store.listMaterial('Thema')).toEqual([])
    expect(await store.readJson('Themen.json')).toBe(1)
  })

  it('deletes a single upload', async () => {
    const store = new MemoryStore()
    await store.uploadMaterial('Thema', 'u1', [{ name: 'a', mimeType: 'image/jpeg', data: new Blob(['a']) }])
    await store.uploadMaterial('Thema', 'u2', [{ name: 'b', mimeType: 'image/jpeg', data: new Blob(['b']) }])
    await store.delete('Thema/material/u1')
    expect((await store.listMaterial('Thema')).map((m) => m.name)).toEqual(['b'])
  })
})
