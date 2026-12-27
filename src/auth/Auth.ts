/**
 * Sign-in behind an interface: `GoogleAuth` (Google Identity Services token client) for the real
 * app, `DemoAuth` for demo mode, development and tests. UI code only ever sees this.
 */
export interface Account {
  email: string
  name?: string
}

export interface Auth {
  /**
   * The signed-in account, or `null`. With Google it is remembered on the device, so it stays
   * set after the access token has expired (see `connected`).
   */
  readonly account: Account | null
  /** Whether there is a valid access token, so Drive can be reached without a tap. */
  readonly connected: boolean
  /**
   * Signs in, or connects the remembered account again. Must run from a tap: Google's sign-in
   * opens a popup, which browsers block otherwise. `switchAccount` lets the user pick another one.
   */
  signIn(options?: { switchAccount?: boolean }): Promise<Account>
  /** Forgets the account and its token on this device. */
  signOut(): Promise<void>
  /**
   * A valid access token for the Drive API, refreshed when it is about to expire (`refresh`
   * forces a new one, e.g. after Drive refused the old one). Throws `AuthRequiredError` when a
   * new token needs the user's tap.
   */
  getAccessToken(options?: { refresh?: boolean }): Promise<string>
  /** Calls `listener` whenever the account or `connected` changes; returns a function that unsubscribes. */
  onChange(listener: (account: Account | null) => void): () => void
}

/** No token without the user: nobody is signed in, or Google needs a tap to give a new one. */
export class AuthRequiredError extends Error {
  constructor(message = 'Sign-in needed') {
    super(message)
    this.name = 'AuthRequiredError'
  }
}

/** Why a sign-in failed, so the UI can say what to do. */
export type AuthFailure =
  /** The user closed Google's popup. */
  | 'cancelled'
  /** The browser blocked the popup. */
  | 'popup-blocked'
  /** Google refused: not a test user, or Family Link has not approved the app. */
  | 'denied'
  /** The user unticked the Drive permission on Google's consent screen. */
  | 'scope'
  /** Google could not be reached. */
  | 'offline'
  | 'failed'

export class AuthError extends Error {
  constructor(
    readonly reason: AuthFailure,
    message: string = reason,
  ) {
    super(message)
    this.name = 'AuthError'
  }
}
