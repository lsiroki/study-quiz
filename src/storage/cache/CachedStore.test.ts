// @vitest-environment node
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { AuthRequiredError } from '../../auth/Auth'
import { DriveApi } from '../drive/DriveApi'
import { DriveStore } from '../drive/DriveStore'
import { FakeDrive } from '../drive/FakeDrive'
import { MemoryStore } from '../MemoryStore'
import { OfflineError, type Store } from '../Store'
import { storeContract } from '../storeContract'
import { IdbCacheDb, MemoryCacheDb } from './CacheDb'
import { CachedStore } from './CachedStore'

/** A store in front of `MemoryStore` that can be cut off, as Drive is without a network or token. */
class Remote implements Store {
  mode: 'ok' | 'offline' | 'signin' | 'broken' = 'ok'
  readonly calls: string[] = []
  constructor(readonly inner: Store = new MemoryStore()) {}
  private async go<T>(call: string, fn: () => Promise<T>): Promise<T> {
    this.calls.push(call)
    if (this.mode === 'offline') throw new OfflineError()
    if (this.mode === 'signin') throw new AuthRequiredError()
    if (this.mode === 'broken') throw new Error('Drive 403: storage quota exceeded')
    return fn()
  }
  readJson<T>(path: string) {
    return this.go(`read ${path}`, () => this.inner.readJson<T>(path))
  }
  writeJson(path: string, value: unknown) {
    return this.go(`write ${path}`, () => this.inner.writeJson(path, value))
  }
  delete(path: string) {
    return this.go(`delete ${path}`, () => this.inner.delete(path))
  }
  listTopics() {
    return this.go('listTopics', () => this.inner.listTopics())
  }
  uploadMaterial(...args: Parameters<Store['uploadMaterial']>) {
    return this.go('upload', () => this.inner.uploadMaterial(...args))
  }
  listMaterial(topicId: string) {
    return this.go(`listMaterial ${topicId}`, () => this.inner.listMaterial(topicId))
  }
  readMaterial(topicId: string, fileId: string) {
    return this.go('readMaterial', () => this.inner.readMaterial(topicId, fileId))
  }
}

function setup(remote = new Remote(), db = new MemoryCacheDb()) {
  let online = true
  const store = new CachedStore(remote, db, { isOnline: () => online && remote.mode !== 'offline', retryMs: [60_000] })
  return {
    remote,
    db,
    store,
    setOnline: (value: boolean) => {
      online = value
      remote.mode = value ? 'ok' : 'offline'
    },
  }
}

const topic = (title: string, createdAt: string) => ({ version: 1, title, createdAt })

storeContract('CachedStore over MemoryStore', () => setup().store)
storeContract('CachedStore over DriveStore', () => {
  const drive = new FakeDrive()
  const api = new DriveApi({ getToken: async () => 't', fetch: drive.fetch, sleep: async () => {} })
  return new CachedStore(new DriveStore(api), new MemoryCacheDb())
})

describe('CachedStore', () => {
  it('asks Drive the first time, then answers from the cache until it is invalidated', async () => {
    const { remote, store } = setup()
    await remote.inner.writeJson('app.json', { n: 1 })
    expect(await store.readJson('app.json')).toEqual({ n: 1 })
    expect(await store.readJson('app.json')).toEqual({ n: 1 })
    expect(remote.calls).toEqual(['read app.json'])
    await remote.inner.writeJson('app.json', { n: 2 }) // another device
    store.invalidate()
    expect(await store.readJson('app.json')).toEqual({ n: 2 })
  })

  it('reads from the cache while offline, and throws for what it never saw', async () => {
    const { store, remote, setOnline } = setup()
    await remote.inner.writeJson('app.json', { n: 1 })
    expect(await store.readJson('app.json')).toEqual({ n: 1 })
    expect(await store.readJson('missing.json')).toBeUndefined()
    store.invalidate()
    setOnline(false)
    expect(await store.readJson('app.json')).toEqual({ n: 1 })
    expect(await store.readJson('missing.json')).toBeUndefined()
    await expect(store.readJson('never.json')).rejects.toBeInstanceOf(OfflineError)
  })

  it('queues writes while offline and writes them to Drive once back online, the last one winning', async () => {
    const { store, remote, setOnline } = setup()
    const statuses: string[] = []
    store.onStatus((s) => statuses.push(`${s.state}:${s.pending}`))
    await store.readJson('Thema/progress-mia.json')
    setOnline(false)
    await store.writeJson('Thema/progress-mia.json', { answers: 1 })
    await store.writeJson('Thema/progress-mia.json', { answers: 2 })
    await store.writeJson('rewards-mia.json', { badges: [] })
    expect(await store.readJson('Thema/progress-mia.json')).toEqual({ answers: 2 })
    expect(store.status).toEqual({ state: 'offline', pending: 2 })
    // Meanwhile another device wrote the same file; this device's later change wins.
    await remote.inner.writeJson('Thema/progress-mia.json', { answers: 99, otherDevice: true })
    setOnline(true)
    expect(await store.flush()).toBe(true)
    expect(await remote.inner.readJson('Thema/progress-mia.json')).toEqual({ answers: 2 })
    expect(await remote.inner.readJson('rewards-mia.json')).toEqual({ badges: [] })
    expect(remote.calls.filter((c) => c.startsWith('write'))).toEqual(['write Thema/progress-mia.json', 'write rewards-mia.json'])
    expect(store.status).toEqual({ state: 'idle', pending: 0 })
    expect(statuses.at(-1)).toBe('idle:0')
  })

  it('keeps the queue in IndexedDB, so answers given offline survive closing the app', async () => {
    const db = new IdbCacheDb(`test-${Math.random()}`)
    const first = setup(new Remote(), db as unknown as MemoryCacheDb)
    first.setOnline(false)
    await first.store.writeJson('Thema/progress-mia.json', { answers: 3 })
    first.store.close()

    const remote = first.remote
    remote.mode = 'ok'
    const again = new CachedStore(remote, db, { isOnline: () => true })
    expect(await again.readJson('Thema/progress-mia.json')).toEqual({ answers: 3 })
    expect(await again.flush()).toBe(true)
    expect(await remote.inner.readJson('Thema/progress-mia.json')).toEqual({ answers: 3 })
    await db.destroy()
  })

  it('lists topics offline with this device’s own changes', async () => {
    const { store, remote, setOnline } = setup()
    await remote.inner.writeJson('Alt/topic.json', topic('Alt', '2026-01-01'))
    await remote.inner.writeJson('Weg/topic.json', topic('Weg', '2026-01-02'))
    expect((await store.listTopics()).map((t) => t.id)).toEqual(['Weg', 'Alt'])
    setOnline(false)
    store.invalidate()
    await store.writeJson('Neu/topic.json', topic('Neu', '2026-02-01'))
    await store.writeJson('Alt/topic.json', { ...topic('Alt umbenannt', '2026-01-01'), todayAt: '2026-03-01' })
    await store.delete('Weg')
    expect((await store.listTopics()).map((t) => t.title)).toEqual(['Alt umbenannt', 'Neu'])
    expect(await store.readJson('Weg/topic.json')).toBeUndefined()
    setOnline(true)
    expect((await store.listTopics()).map((t) => t.title)).toEqual(['Alt umbenannt', 'Neu'])
    expect((await remote.inner.listTopics()).map((t) => t.title)).toEqual(['Alt umbenannt', 'Neu'])
  })

  it('writes in order: a topic deleted and made again ends up made again', async () => {
    const { store, remote, setOnline } = setup()
    await store.writeJson('T/topic.json', topic('T', '2026-01-01'))
    await store.flush()
    setOnline(false)
    await store.writeJson('T/questions.json', { n: 1 }) // made pointless by the delete
    await store.delete('T')
    await store.writeJson('T/topic.json', topic('T neu', '2026-02-01'))
    setOnline(true)
    await store.flush()
    expect(remote.calls.filter((c) => !c.startsWith('read') && !c.startsWith('list'))).toEqual([
      'write T/topic.json',
      'delete T',
      'write T/topic.json',
    ])
    expect(await remote.inner.readJson('T/topic.json')).toEqual(topic('T neu', '2026-02-01'))
    expect(await remote.inner.readJson('T/questions.json')).toBeUndefined()
  })

  it('waits for a sign-in when Google needs a tap, then writes what waited', async () => {
    const { store, remote } = setup()
    remote.mode = 'signin'
    await store.writeJson('app.json', { n: 1 })
    await vi.waitFor(() => expect(store.status).toEqual({ state: 'signin', pending: 1 }))
    remote.mode = 'ok'
    expect(await store.flush()).toBe(true)
    expect(await remote.inner.readJson('app.json')).toEqual({ n: 1 })
  })

  it('keeps a write Drive refused and tries it again later', async () => {
    const { store, remote } = setup()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    remote.mode = 'broken'
    await store.writeJson('app.json', { n: 1 })
    await vi.waitFor(() => expect(store.status).toEqual({ state: 'error', pending: 1 }))
    expect(await store.readJson('app.json')).toEqual({ n: 1 })
    remote.mode = 'ok'
    expect(await store.flush()).toBe(true)
    expect(await remote.inner.readJson('app.json')).toEqual({ n: 1 })
    error.mockRestore()
  })

  it('does not let a slow read from Drive overwrite a change made meanwhile', async () => {
    const remote = new Remote()
    await remote.inner.writeJson('app.json', { n: 1 })
    let release: () => void = () => {}
    const slow = new Promise<void>((resolve) => (release = resolve))
    const readJson = remote.readJson.bind(remote)
    remote.readJson = async <T,>(path: string) => {
      const value = await readJson<T>(path)
      await slow
      return value
    }
    const { store } = setup(remote)
    const reading = store.readJson('app.json')
    await store.writeJson('app.json', { n: 2 })
    release()
    expect(await reading).toEqual({ n: 2 })
    expect(await store.readJson('app.json')).toEqual({ n: 2 })
  })

  it('with Drive behind it, works through a whole offline day', async () => {
    const drive = new FakeDrive()
    const api = new DriveApi({ getToken: async () => 't', fetch: drive.fetch, sleep: async () => {} })
    const store = new CachedStore(new DriveStore(api), new MemoryCacheDb(), { isOnline: () => !drive.offline })
    await store.writeJson('app.json', { version: 1, children: [{ id: 'mia' }] })
    await store.writeJson('Thema/topic.json', topic('Thema', '2026-12-20'))
    await store.flush()
    expect(await store.listTopics()).toHaveLength(1)
    drive.offline = true
    store.invalidate()
    await store.writeJson('Thema/progress-mia.json', { version: 1, cards: { 'q-1': { box: 2 } } })
    expect((await store.listTopics()).map((t) => t.id)).toEqual(['Thema'])
    expect(await store.readJson('app.json')).toEqual({ version: 1, children: [{ id: 'mia' }] })
    expect(store.status.pending).toBe(1)
    drive.offline = false
    expect(await store.flush()).toBe(true)
    expect(JSON.parse(drive.text('Study Quiz/Thema/progress-mia.json')!)).toEqual({ version: 1, cards: { 'q-1': { box: 2 } } })
  })
})

describe('IdbCacheDb', () => {
  it('keeps values by key and deletes everything for good', async () => {
    const db = new IdbCacheDb(`test-${Math.random()}`)
    await db.set('a', { x: [1] })
    await db.set('b', 2)
    expect(await db.get('a')).toEqual({ x: [1] })
    expect((await db.keys()).sort()).toEqual(['a', 'b'])
    await db.delete('b')
    expect(await db.get('b')).toBeUndefined()
    await db.destroy()
    const again = new IdbCacheDb(db.name)
    expect(await again.keys()).toEqual([])
    await again.destroy()
  })
})
