import { describe, expect, it } from 'vitest'
import { hashPin } from '../auth/pin'
import { childName, newChildId, readApp, saveChild, updateApp } from './app'
import { paths } from './files'
import { MemoryStore } from './MemoryStore'

describe('app.json', () => {
  it('reads as empty before it exists', async () => {
    expect(await readApp(new MemoryStore())).toEqual({ version: 1, children: [] })
  })

  it('adds a child, changes it, and keeps the PIN beside it', async () => {
    const store = new MemoryStore()
    const pin = await hashPin('1234')
    await updateApp(store, (app) => ({ ...app, pin }))
    await saveChild(store, { id: 'kind-1', name: 'Mia', avatar: '🦊' })
    await saveChild(store, { id: 'kind-1', name: 'Mia Sophie', avatar: '🐼' })
    expect(await store.readJson(paths.app)).toEqual({
      version: 1,
      pin,
      children: [{ id: 'kind-1', name: 'Mia Sophie', avatar: '🐼' }],
    })
  })

  it('checks a name and makes ids that fit in a file name', () => {
    expect(childName('  Mia  ')).toBe('Mia')
    expect(childName('')).toBeUndefined()
    expect(childName('x'.repeat(21))).toBeUndefined()
    expect(newChildId()).toMatch(/^kind-[0-9a-f]{8}$/)
  })
})
