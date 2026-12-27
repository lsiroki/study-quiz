// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { OfflineError } from '../Store'
import { storeContract } from '../storeContract'
import { DriveApi, DriveError } from './DriveApi'
import { DriveStore } from './DriveStore'
import { FakeDrive } from './FakeDrive'

const noSleep = () => Promise.resolve()

function setup(drive = new FakeDrive()) {
  const api = new DriveApi({ getToken: async () => 'token', fetch: drive.fetch, sleep: noSleep })
  return { drive, api, store: new DriveStore(api) }
}

storeContract('DriveStore', () => setup().store)

describe('DriveStore', () => {
  it('creates "Study Quiz" in My Drive on the first sign-in and keeps the app’s layout in it', async () => {
    const { drive, store } = setup()
    await store.writeJson('app.json', { version: 1, children: [] })
    await store.writeJson('Flüsse Europas/topic.json', { version: 1, title: 'Flüsse Europas', createdAt: '2026-12-20' })
    await store.writeJson('Flüsse Europas/progress-mia.json', { version: 1, cards: {}, history: [] })
    await store.writeJson('settings/gemini-key.json', { version: 1, key: 'AIza' })
    await store.uploadMaterial('Flüsse Europas', 'u1', [{ name: 'seite1.jpg', mimeType: 'image/jpeg', data: new Blob(['jpg']) }])
    expect(drive.paths()).toEqual([
      'Study Quiz/',
      'Study Quiz/Flüsse Europas/',
      'Study Quiz/Flüsse Europas/material/',
      'Study Quiz/Flüsse Europas/material/u1/',
      'Study Quiz/Flüsse Europas/material/u1/seite1.jpg',
      'Study Quiz/Flüsse Europas/progress-mia.json',
      'Study Quiz/Flüsse Europas/topic.json',
      'Study Quiz/app.json',
      'Study Quiz/settings/',
      'Study Quiz/settings/gemini-key.json',
    ])
    expect(JSON.parse(drive.text('Study Quiz/app.json')!)).toEqual({ version: 1, children: [] })
  })

  it('finds the folder by name on another device and reads what the first one wrote', async () => {
    const { drive, store } = setup()
    await store.writeJson('Thema/topic.json', { version: 1, title: 'Thema', createdAt: '2026-12-20' })
    await store.writeJson('Thema/questions.json', { version: 1, questions: [{ id: 'q-1' }] })
    const other = setup(drive).store
    expect(await other.listTopics()).toEqual([{ id: 'Thema', title: 'Thema', createdAt: '2026-12-20' }])
    expect(await other.readJson('Thema/questions.json')).toEqual({ version: 1, questions: [{ id: 'q-1' }] })
    expect(drive.paths().filter((p) => p === 'Study Quiz/')).toHaveLength(1)
  })

  it('sees files another device made or changed after it first looked', async () => {
    const { drive, store } = setup()
    const other = setup(drive).store
    expect(await store.readJson('app.json')).toBeUndefined()
    await other.writeJson('app.json', { version: 1, children: [{ id: 'mia' }] })
    vi.useFakeTimers({ now: Date.now() + 10_000, toFake: ['Date'] })
    try {
      expect(await store.readJson('app.json')).toEqual({ version: 1, children: [{ id: 'mia' }] })
    } finally {
      vi.useRealTimers()
    }
    drive.setText('Study Quiz/app.json', '{"version":1,"children":[]}')
    expect(await store.readJson('app.json')).toEqual({ version: 1, children: [] })
    // It writes into the other device's file instead of making a second one.
    await store.writeJson('app.json', { version: 1, children: [{ id: 'ben' }] })
    expect(drive.paths().filter((p) => p.endsWith('app.json'))).toEqual(['Study Quiz/app.json'])
  })

  it('picks the oldest folder when two devices created one at the same time', async () => {
    const drive = new FakeDrive()
    const first = setup(drive).store
    const second = setup(drive).store
    await Promise.all([first.writeJson('a.json', 1), second.writeJson('b.json', 2)])
    // Both made a "Study Quiz" (neither saw the other's); a third device takes the oldest.
    const third = setup(drive).store
    expect(await third.readJson('a.json')).toBe(1)
  })

  it('makes a folder and a file once, also when written to at the same time', async () => {
    const { drive, store } = setup()
    await Promise.all([
      store.writeJson('Thema/progress-mia.json', { n: 1 }),
      store.writeJson('Thema/progress-mia.json', { n: 2 }),
      store.writeJson('Thema/questions.json', { n: 3 }),
    ])
    expect(drive.paths()).toEqual([
      'Study Quiz/',
      'Study Quiz/Thema/',
      'Study Quiz/Thema/progress-mia.json',
      'Study Quiz/Thema/questions.json',
    ])
    expect(await store.readJson('Thema/progress-mia.json')).toEqual({ n: 2 })
  })

  it('creates a file again that another device deleted', async () => {
    const { drive, store } = setup()
    await store.writeJson('Thema/topic.json', { n: 1 })
    await setup(drive).store.delete('Thema')
    expect(await store.readJson('Thema/topic.json')).toBeUndefined()
    await store.writeJson('Thema/topic.json', { n: 2 })
    expect(await setup(drive).store.readJson('Thema/topic.json')).toEqual({ n: 2 })
  })

  it('moves deleted things to the bin rather than deleting them for good', async () => {
    const { drive, store } = setup()
    await store.writeJson('Thema/topic.json', { n: 1 })
    await store.delete('Thema')
    expect(drive.requests.filter((r) => r.startsWith('PATCH /drive/v3/files/'))).toHaveLength(1)
    expect(drive.requests.some((r) => r.startsWith('DELETE'))).toBe(false)
  })

  it('asks for a new token once when Drive refuses the old one', async () => {
    const drive = new FakeDrive({ isValidToken: (t) => t === 'new' })
    const getToken = vi.fn(async (options?: { refresh?: boolean }) => (options?.refresh ? 'new' : 'old'))
    const store = new DriveStore(new DriveApi({ getToken, fetch: drive.fetch, sleep: noSleep }))
    await store.writeJson('app.json', 1)
    expect(getToken).toHaveBeenCalledWith({ refresh: true })
    expect(await store.readJson('app.json')).toBe(1)
  })

  it('tries again after a rate limit or a server error, then gives up', async () => {
    const { drive, store } = setup()
    drive.failNext(429, 503)
    await store.writeJson('app.json', 1)
    expect(await store.readJson('app.json')).toBe(1)
    drive.failNext(500, 500, 500, 500)
    await expect(store.readJson('app.json')).rejects.toBeInstanceOf(DriveError)
  })

  it('says it is offline when the network is gone, and works again once it is back', async () => {
    const { drive, store } = setup()
    drive.offline = true
    await expect(store.readJson('app.json')).rejects.toBeInstanceOf(OfflineError)
    drive.offline = false
    await store.writeJson('app.json', 1)
    expect(await store.readJson('app.json')).toBe(1)
  })

  it('reads all pages of a long listing', async () => {
    const { drive, store } = setup(new FakeDrive({ pageSize: 2 }))
    for (let i = 0; i < 3; i++) await store.writeJson(`T${i}/topic.json`, { version: 1, title: `T${i}`, createdAt: `2026-01-0${i + 1}` })
    expect((await setup(drive).store.listTopics()).map((t) => t.id)).toEqual(['T2', 'T1', 'T0'])
  })
})
