/**
 * Sign-in behind an interface: `GoogleAuth` (W7, Google Identity Services token client) for the
 * real app, `DemoAuth` for demo mode, development and tests. UI code only ever sees this.
 */
export interface Account {
  email: string
  name?: string
}

export interface Auth {
  /** The signed-in account, or `null`. */
  readonly account: Account | null
  signIn(): Promise<Account>
  signOut(): Promise<void>
  /** A valid access token for the Drive API, refreshed when it is about to expire. */
  getAccessToken(): Promise<string>
  /** Calls `listener` whenever the account changes; returns a function that unsubscribes. */
  onChange(listener: (account: Account | null) => void): () => void
}
