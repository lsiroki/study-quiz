import { describe, expect, it, vi } from 'vitest'
import { DemoAuth } from './DemoAuth'

describe('DemoAuth', () => {
  const account = { email: 'eltern@example.com' }

  it('starts signed in by default and gives a token', async () => {
    const auth = new DemoAuth(account)
    expect(auth.account).toEqual(account)
    expect(await auth.getAccessToken()).toBe('demo-token')
  })

  it('signs out and in, telling its listeners', async () => {
    const auth = new DemoAuth(account)
    const listener = vi.fn()
    const unsubscribe = auth.onChange(listener)
    await auth.signOut()
    expect(auth.account).toBeNull()
    await expect(auth.getAccessToken()).rejects.toThrow()
    await auth.signIn()
    unsubscribe()
    await auth.signOut()
    expect(listener.mock.calls).toEqual([[null], [account]])
  })
})
