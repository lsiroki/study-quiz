import { DemoAuth } from './auth/DemoAuth'
import type { Account, Auth } from './auth/Auth'
import { GoogleAuth, loadGis, type GisOAuth2 } from './auth/GoogleAuth'
import { FakeGenerator } from './ai/FakeGenerator'
import { GeminiGenerator } from './ai/GeminiGenerator'
import type { QuestionGenerator } from './ai/QuestionGenerator'
import { appMode, config } from './config'
import { sampleParent, seedSampleData } from './sample/sampleData'
import { CachedStore, type Sync } from './storage/cache/CachedStore'
import { IdbCacheDb } from './storage/cache/CacheDb'
import { DriveApi } from './storage/drive/DriveApi'
import { DriveStore } from './storage/drive/DriveStore'
import { localKeyCopy, memoryKeyCopy, readGeminiKey, type KeyCopy } from './storage/geminiKey'
import { MemoryStore } from './storage/MemoryStore'
import type { Store } from './storage/Store'
import { localTopUpPause, memoryTopUpPause, type TopUpPause } from './upload/topUp'

/** The implementations the app's screens run on, for one account. */
export interface Services {
  demo: boolean
  auth: Auth
  store: Store
  generator: QuestionGenerator
  /** The device's copy of the Gemini key (D-3). */
  keyCopy: KeyCopy
  /** Where the automatic top-up keeps its pause after a failure (W9). */
  topUpPause: TopUpPause
  /** How the writes to Drive are getting on; Google only. */
  sync?: Sync
  /** Signs out and removes this account's data from the device; Google only. */
  signOut?: () => Promise<void>
}

/** What the app starts with: the sample data, or Google with a sign-in first. */
export type Boot = { kind: 'demo'; services: Services } | { kind: 'google'; gate: AccountGate }

export async function boot(search: string): Promise<Boot> {
  const mode = appMode(search)
  if (mode === 'demo') return { kind: 'demo', services: await createDemoServices() }
  const google =
    import.meta.env.DEV && mode === 'fake-google'
      ? await (await import('./dev/fakeGoogle')).createFakeGoogle()
      : realGoogle()
  return { kind: 'google', gate: new AccountGate(google) }
}

export async function createDemoServices(): Promise<Services> {
  const store = new MemoryStore()
  await seedSampleData(store)
  return {
    demo: true,
    auth: new DemoAuth(sampleParent),
    store,
    generator: new FakeGenerator({ delayMs: 2500 }),
    keyCopy: memoryKeyCopy(),
    topUpPause: memoryTopUpPause(),
  }
}

/** What talks to Google: the sign-in library and `fetch` for Drive (simulated in development). */
export interface GoogleBackend {
  loadGis: () => Promise<GisOAuth2>
  fetch: typeof fetch
  /** Set for the simulated Google, so it does not share the real sign-in's remembered account. */
  simulated?: boolean
  /** The simulated Google's stand-in for Gemini; Gemini itself when left out. */
  generator?: QuestionGenerator
}

function realGoogle(): GoogleBackend {
  return { loadGis, fetch: (input, init) => globalThis.fetch(input, init) }
}

export function createGoogleAuth(backend: GoogleBackend, storage: Storage = localStorage): GoogleAuth {
  return new GoogleAuth({
    clientId: config.googleClientId || 'simulated-client',
    loadGis: backend.loadGis,
    fetchAccount: (token) => new DriveApi({ getToken: async () => token, fetch: backend.fetch }).about(),
    storage,
    ...(backend.simulated ? { storageKey: 'study-quiz:fake-auth' } : {}),
    hasUserActivation: () =>
      (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive ?? true,
  })
}

/** One signed-in account's services, with what has to be undone when it ends. */
export interface Session {
  email: string
  services: Services
  close(): void
}

/**
 * The account's data in its Drive, behind the IndexedDB cache (one database per account), and
 * the device's copy of its Gemini key. Writes waiting for Drive go out when the device comes
 * online, when the child connects again, and when the app comes back to the foreground, which
 * also makes the next reads ask Drive again (the child may have used another device).
 */
export function openGoogleSession(auth: Auth, account: Account, backend: GoogleBackend): Session {
  const api = new DriveApi({ getToken: (options) => auth.getAccessToken(options), fetch: backend.fetch })
  const db = new IdbCacheDb(`study-quiz:${account.email}`)
  const store = new CachedStore(new DriveStore(api), db)
  const keyCopy = localKeyCopy(account.email)
  const topUpPause = localTopUpPause(account.email)
  const onOnline = () => void store.flush()
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return
    store.invalidate()
    void store.flush()
  }
  // Connected again (a tap on "Verbinden"): what waited goes out, and what was read meanwhile
  // came from the cache, so it is read again.
  const offAuth = auth.onChange(() => {
    if (!auth.connected) return
    store.invalidate()
    void store.flush()
  })
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisible)
  const close = () => {
    store.close()
    offAuth()
    window.removeEventListener('online', onOnline)
    document.removeEventListener('visibilitychange', onVisible)
  }
  return {
    email: account.email,
    close,
    services: {
      demo: false,
      auth,
      store,
      generator:
        backend.generator ??
        new GeminiGenerator({ getKey: () => readGeminiKey(store, keyCopy), model: config.geminiModel }),
      keyCopy,
      topUpPause,
      sync: store,
      signOut: async () => {
        close()
        keyCopy.remove()
        topUpPause.set(undefined)
        await db.destroy().catch((error: unknown) => console.error(error))
        await auth.signOut()
      },
    },
  }
}

export type GateState =
  | { kind: 'signed-out' }
  /** The device knows the account, but Google needs a tap for a token (a new day, say). */
  | { kind: 'connect'; account: Account }
  | { kind: 'ready'; account: Account; services: Services }

/**
 * Which screen the Google app shows: the sign-in, "continue as …" (a tap for a new token), or
 * the app for the signed-in account. Offline, the app opens from the cache without a token; once
 * it runs, an expired token only shows the "connect" banner, so a quiz is never interrupted.
 */
export class AccountGate {
  readonly auth: Auth
  private session: Session | null = null
  private state: GateState = { kind: 'signed-out' }
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly backend: GoogleBackend,
    options: { auth?: Auth; isOnline?: () => boolean; open?: typeof openGoogleSession } = {},
  ) {
    this.auth = options.auth ?? createGoogleAuth(backend)
    this.isOnline = options.isOnline ?? (() => navigator.onLine !== false)
    this.open = options.open ?? openGoogleSession
    this.auth.onChange(() => this.update())
    window.addEventListener('online', () => this.update())
    window.addEventListener('offline', () => this.update())
    this.update()
  }

  private readonly isOnline: () => boolean
  private readonly open: typeof openGoogleSession

  get current(): GateState {
    return this.state
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): GateState => this.state

  private update() {
    const account = this.auth.account
    if (this.session && this.session.email !== account?.email) {
      this.session.close()
      this.session = null
    }
    let next: GateState
    if (!account) next = { kind: 'signed-out' }
    else if (this.session || this.auth.connected || !this.isOnline()) {
      this.session ??= this.open(this.auth, account, this.backend)
      next = { kind: 'ready', account, services: this.session.services }
    } else next = { kind: 'connect', account }
    const same =
      next.kind === this.state.kind &&
      ('account' in next ? next.account.email : '') === ('account' in this.state ? this.state.account.email : '')
    if (same) return
    this.state = next
    for (const listener of this.listeners) listener()
  }
}
