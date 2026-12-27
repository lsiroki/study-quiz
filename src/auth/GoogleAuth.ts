import { AuthError, AuthRequiredError, type Account, type Auth, type AuthFailure } from './Auth'

/** The only scope the app asks for (D-20): the files it created itself, nothing else. */
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

/** A new token is fetched this long before the old one expires. */
export const REFRESH_MARGIN_MS = 5 * 60 * 1000

/** The part of Google Identity Services (`google.accounts.oauth2`) the app uses. */
export interface GisOAuth2 {
  initTokenClient(config: {
    client_id: string
    scope: string
    include_granted_scopes?: boolean
    callback: (response: TokenResponse) => void
    error_callback?: (error: { type?: string }) => void
  }): { requestAccessToken(overrides?: { prompt?: string; login_hint?: string }): void }
}

export interface TokenResponse {
  access_token?: string
  /** Seconds; Google sends a number, older versions a string. */
  expires_in?: number | string
  scope?: string
  error?: string
  error_description?: string
}

/** Where the account and its token are remembered between visits (`localStorage`). */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface GoogleAuthOptions {
  clientId: string
  /** Loads Google Identity Services; `loadGis` below for the real one. */
  loadGis: () => Promise<GisOAuth2>
  /** The account a token belongs to (the Drive API's `about`, which `drive.file` allows). */
  fetchAccount: (token: string) => Promise<Account>
  storage?: KeyValueStorage
  /** The key in `storage` (the simulated Google keeps its own, apart from the real one's). */
  storageKey?: string
  now?: () => number
  /**
   * Whether the page has a fresh tap to open Google's popup with. Without one the popup would be
   * blocked, so a token that needs it is not even tried for (`navigator.userActivation`).
   */
  hasUserActivation?: () => boolean
}

interface Remembered {
  account: Account
  token?: string
  expiresAt?: number
}

const STORAGE_KEY = 'study-quiz:auth'

/**
 * Google sign-in with the Google Identity Services token client (D-1, D-20). The token lives an
 * hour; the account and the token are remembered in `localStorage`, so a reload within the hour
 * needs nothing, and later the remembered account comes back with one tap (`signIn`), without
 * choosing it again. Google gives no refresh token to a browser app: a new token is asked for a
 * few minutes before the old one expires, silently (Google's popup opens and closes by itself),
 * which works while the user is tapping; otherwise `getAccessToken` throws `AuthRequiredError`
 * and the UI offers to connect again. Signing out forgets the account here and leaves the grant
 * at Google, so the next sign-in needs no new consent (and no new Family Link approval).
 */
export class GoogleAuth implements Auth {
  private remembered: Remembered | null
  private readonly listeners = new Set<(account: Account | null) => void>()
  private client: { requestAccessToken(overrides?: { prompt?: string; login_hint?: string }): void } | null = null
  private pending: { resolve: (r: TokenResponse) => void; reject: (e: unknown) => void } | null = null
  private inFlight: Promise<string> | null = null
  /** Set when a silent refresh failed: only a tap on "connect" (`signIn`) tries again. */
  private needsUser = false
  private readonly storage: KeyValueStorage | undefined
  private readonly now: () => number

  constructor(private readonly options: GoogleAuthOptions) {
    this.storage = options.storage
    this.now = options.now ?? (() => Date.now())
    this.remembered = this.restore()
    // Load the library up front: loading it on the tap would use up the tap, and the browser
    // would then block Google's popup.
    options.loadGis().catch(() => {})
  }

  get account(): Account | null {
    return this.remembered?.account ?? null
  }

  get connected(): boolean {
    const r = this.remembered
    return !!r?.token && !!r.expiresAt && r.expiresAt - this.now() > REFRESH_MARGIN_MS
  }

  async signIn(options: { switchAccount?: boolean } = {}): Promise<Account> {
    const known = options.switchAccount ? undefined : this.remembered?.account
    const response = await this.requestToken(known ? '' : 'select_account', known?.email)
    let account: Account
    try {
      account = await this.options.fetchAccount(response.token)
    } catch (error) {
      throw new AuthError(navigator.onLine === false ? 'offline' : 'failed', String(error))
    }
    this.needsUser = false
    this.save({ account, token: response.token, expiresAt: response.expiresAt })
    return account
  }

  async signOut(): Promise<void> {
    this.needsUser = false
    this.save(null)
  }

  async getAccessToken(options: { refresh?: boolean } = {}): Promise<string> {
    if (!options.refresh && this.connected) return this.remembered!.token!
    const r = this.remembered
    if (!r) throw new AuthRequiredError('Nobody is signed in')
    // An expiring token is still good for the next few minutes: use it while it lasts.
    const stillValid = !options.refresh && r.token && r.expiresAt && r.expiresAt > this.now() + 10_000
    const canAsk = !this.needsUser && (this.options.hasUserActivation?.() ?? true)
    if (!canAsk) {
      if (stillValid) return r.token!
      throw new AuthRequiredError('A new token needs a tap')
    }
    this.inFlight ??= this.refresh(r.account).finally(() => (this.inFlight = null))
    try {
      return await this.inFlight
    } catch (error) {
      if (stillValid) return r.token!
      throw error
    }
  }

  onChange(listener: (account: Account | null) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private async refresh(account: Account): Promise<string> {
    try {
      const response = await this.requestToken('', account.email)
      this.save({ account, token: response.token, expiresAt: response.expiresAt })
      return response.token
    } catch (error) {
      this.needsUser = true
      this.save({ account }) // the old token is no use any more
      throw new AuthRequiredError(error instanceof Error ? error.message : String(error))
    }
  }

  private async requestToken(prompt: string, loginHint?: string): Promise<{ token: string; expiresAt: number }> {
    let gis: GisOAuth2
    try {
      gis = await this.options.loadGis()
    } catch (error) {
      throw new AuthError('offline', String(error))
    }
    this.client ??= gis.initTokenClient({
      client_id: this.options.clientId,
      scope: DRIVE_FILE_SCOPE,
      // Only what is asked for now, not scopes granted to this client before.
      include_granted_scopes: false,
      callback: (response) => this.settle((p) => p.resolve(response)),
      error_callback: (error) =>
        this.settle((p) => p.reject(new AuthError(gisFailure(error.type), error.type ?? 'unknown'))),
    })
    // A request still open (its popup closed without an answer) gives way to the new one.
    this.settle((p) => p.reject(new AuthError('cancelled', 'superseded')))
    const response = await new Promise<TokenResponse>((resolve, reject) => {
      this.pending = { resolve, reject }
      this.client!.requestAccessToken({ prompt, ...(loginHint ? { login_hint: loginHint } : {}) })
    })
    if (response.error || !response.access_token) {
      const reason: AuthFailure = response.error === 'access_denied' ? 'denied' : 'failed'
      throw new AuthError(reason, `${response.error ?? 'no token'}${response.error_description ? `: ${response.error_description}` : ''}`)
    }
    if (!(response.scope ?? '').split(' ').includes(DRIVE_FILE_SCOPE)) {
      throw new AuthError('scope', `granted: ${response.scope ?? ''}`)
    }
    const seconds = Number(response.expires_in ?? 3600)
    return { token: response.access_token, expiresAt: this.now() + (Number.isFinite(seconds) ? seconds : 3600) * 1000 }
  }

  private settle(fn: (pending: { resolve: (r: TokenResponse) => void; reject: (e: unknown) => void }) => void) {
    const pending = this.pending
    this.pending = null
    if (pending) fn(pending)
  }

  private restore(): Remembered | null {
    try {
      const text = this.storage?.getItem(this.options.storageKey ?? STORAGE_KEY)
      const value = text ? (JSON.parse(text) as Remembered) : null
      return value?.account?.email ? value : null
    } catch {
      return null
    }
  }

  private save(value: Remembered | null) {
    const before = `${this.remembered?.account.email}|${this.connected}`
    this.remembered = value
    if (value) this.storage?.setItem(this.options.storageKey ?? STORAGE_KEY, JSON.stringify(value))
    else this.storage?.removeItem(this.options.storageKey ?? STORAGE_KEY)
    if (`${value?.account.email}|${this.connected}` !== before) {
      for (const listener of this.listeners) listener(this.account)
    }
  }
}

function gisFailure(type: string | undefined): AuthFailure {
  if (type === 'popup_closed') return 'cancelled'
  if (type === 'popup_failed_to_open') return 'popup-blocked'
  return 'failed'
}

const GIS_SRC = 'https://accounts.google.com/gsi/client'
let gisScript: Promise<GisOAuth2> | null = null

/** Loads Google Identity Services once, from Google. */
export function loadGis(): Promise<GisOAuth2> {
  gisScript ??= new Promise<GisOAuth2>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.onload = () => {
      const oauth2 = (window as unknown as { google?: { accounts?: { oauth2?: GisOAuth2 } } }).google?.accounts?.oauth2
      if (oauth2) resolve(oauth2)
      else reject(new Error('Google Identity Services did not load'))
    }
    script.onerror = () => reject(new Error(`Could not load ${GIS_SRC}`))
    document.head.append(script)
  }).catch((error: unknown) => {
    gisScript = null // try again next time, e.g. once back online
    throw error
  })
  return gisScript
}
