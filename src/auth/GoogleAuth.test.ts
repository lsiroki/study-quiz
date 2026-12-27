import { describe, expect, it, vi } from 'vitest'
import { AuthError, AuthRequiredError } from './Auth'
import { DRIVE_FILE_SCOPE, GoogleAuth, type GisOAuth2, type TokenResponse } from './GoogleAuth'

/** A Google Identity Services stand-in: each token request answers with the next response. */
function fakeGis(responses: (TokenResponse | { errorType: string })[]) {
  const requests: { prompt?: string; login_hint?: string }[] = []
  const gis: GisOAuth2 = {
    initTokenClient: (config) => ({
      requestAccessToken: (overrides = {}) => {
        requests.push(overrides)
        const next = responses.shift() ?? { error: 'no more responses' }
        queueMicrotask(() => ('errorType' in next ? config.error_callback?.({ type: next.errorType }) : config.callback(next)))
      },
    }),
  }
  return { gis, requests }
}

const token = (access_token: string, scope = DRIVE_FILE_SCOPE): TokenResponse => ({ access_token, expires_in: 3599, scope })

function memoryStorage() {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k), map }
}

function setup(responses: Parameters<typeof fakeGis>[0], options: { storage?: ReturnType<typeof memoryStorage>; activation?: boolean } = {}) {
  let now = Date.parse('2026-12-27T10:00:00Z')
  const { gis, requests } = fakeGis(responses)
  const storage = options.storage ?? memoryStorage()
  const fetchAccount = vi.fn(async (t: string) => ({ email: 'mia@example.com', name: `Mia (${t})` }))
  const auth = new GoogleAuth({
    clientId: 'client.apps.googleusercontent.com',
    loadGis: async () => gis,
    fetchAccount,
    storage,
    now: () => now,
    hasUserActivation: () => options.activation ?? true,
  })
  return { auth, requests, storage, fetchAccount, advance: (ms: number) => (now += ms) }
}

describe('GoogleAuth', () => {
  it('signs in with drive.file only, letting the child choose the account', async () => {
    const { auth, requests, fetchAccount } = setup([token('t1')])
    const listener = vi.fn()
    auth.onChange(listener)
    expect(auth.account).toBeNull()
    expect(await auth.signIn()).toEqual({ email: 'mia@example.com', name: 'Mia (t1)' })
    expect(requests).toEqual([{ prompt: 'select_account' }])
    expect(fetchAccount).toHaveBeenCalledWith('t1')
    expect(auth.connected).toBe(true)
    expect(await auth.getAccessToken()).toBe('t1')
    expect(listener).toHaveBeenCalledWith({ email: 'mia@example.com', name: 'Mia (t1)' })
  })

  it('remembers the account and its token across a reload', async () => {
    const first = setup([token('t1')])
    await first.auth.signIn()
    const again = setup([], { storage: first.storage })
    expect(again.auth.account?.email).toBe('mia@example.com')
    expect(again.auth.connected).toBe(true)
    expect(await again.auth.getAccessToken()).toBe('t1')
  })

  it('gets a new token silently a few minutes before the old one expires', async () => {
    const { auth, requests, advance } = setup([token('t1'), token('t2')])
    await auth.signIn()
    advance(56 * 60 * 1000)
    expect(auth.connected).toBe(false)
    expect(await auth.getAccessToken()).toBe('t2')
    expect(requests[1]).toEqual({ prompt: '', login_hint: 'mia@example.com' })
    expect(auth.connected).toBe(true)
  })

  it('asks only once for concurrent callers', async () => {
    const { auth, requests, advance } = setup([token('t1'), token('t2')])
    await auth.signIn()
    advance(60 * 60 * 1000)
    expect(await Promise.all([auth.getAccessToken(), auth.getAccessToken()])).toEqual(['t2', 't2'])
    expect(requests).toHaveLength(2)
  })

  it('without a tap, keeps using a token that still lasts and needs the user once it has expired', async () => {
    const storage = memoryStorage()
    await setup([token('t1')], { storage }).auth.signIn()
    const { auth, requests, advance } = setup([token('t2')], { storage, activation: false })
    advance(57 * 60 * 1000)
    expect(await auth.getAccessToken()).toBe('t1')
    advance(5 * 60 * 1000)
    await expect(auth.getAccessToken()).rejects.toBeInstanceOf(AuthRequiredError)
    expect(requests).toHaveLength(0)
    expect(auth.account?.email).toBe('mia@example.com')
  })

  it('after a failed silent refresh, waits for a tap on "connect", which needs no account choice', async () => {
    const { auth, requests, advance } = setup([token('t1'), { errorType: 'popup_closed' }, token('t3')])
    await auth.signIn()
    advance(60 * 60 * 1000)
    await expect(auth.getAccessToken()).rejects.toBeInstanceOf(AuthRequiredError)
    await expect(auth.getAccessToken()).rejects.toBeInstanceOf(AuthRequiredError)
    expect(requests).toHaveLength(2)
    await auth.signIn()
    expect(requests[2]).toEqual({ prompt: '', login_hint: 'mia@example.com' })
    expect(await auth.getAccessToken()).toBe('t3')
  })

  it('renews a token Drive refused', async () => {
    const { auth } = setup([token('t1'), token('t2')])
    await auth.signIn()
    expect(await auth.getAccessToken({ refresh: true })).toBe('t2')
  })

  it('says why a sign-in failed', async () => {
    const reason = async (response: Parameters<typeof fakeGis>[0][number]) => {
      const error = await setup([response]).auth.signIn().catch((e: unknown) => e)
      return error instanceof AuthError ? error.reason : error
    }
    expect(await reason({ errorType: 'popup_closed' })).toBe('cancelled')
    expect(await reason({ errorType: 'popup_failed_to_open' })).toBe('popup-blocked')
    expect(await reason({ error: 'access_denied' })).toBe('denied')
    expect(await reason(token('t', 'openid'))).toBe('scope')
  })

  it('switches to another account when asked', async () => {
    const { auth, requests } = setup([token('t1'), token('t2')])
    await auth.signIn()
    await auth.signIn({ switchAccount: true })
    expect(requests[1]).toEqual({ prompt: 'select_account' })
  })

  it('signs out, forgetting the account on this device', async () => {
    const { auth, storage } = setup([token('t1')])
    await auth.signIn()
    const listener = vi.fn()
    auth.onChange(listener)
    await auth.signOut()
    expect(auth.account).toBeNull()
    expect(auth.connected).toBe(false)
    expect(storage.map.size).toBe(0)
    expect(listener).toHaveBeenCalledWith(null)
    await expect(auth.getAccessToken()).rejects.toBeInstanceOf(AuthRequiredError)
  })
})
