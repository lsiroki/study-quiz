import type { Account, Auth } from './Auth'

/** An `Auth` that signs in a fixed account without Google, for demo mode and tests. */
export class DemoAuth implements Auth {
  private current: Account | null
  private readonly listeners = new Set<(account: Account | null) => void>()

  constructor(
    private readonly demoAccount: Account,
    options: { signedIn?: boolean } = {},
  ) {
    this.current = options.signedIn === false ? null : demoAccount
  }

  get account(): Account | null {
    return this.current
  }

  async signIn(): Promise<Account> {
    this.set(this.demoAccount)
    return this.demoAccount
  }

  async signOut(): Promise<void> {
    this.set(null)
  }

  async getAccessToken(): Promise<string> {
    if (!this.current) throw new Error('Not signed in')
    return 'demo-token'
  }

  onChange(listener: (account: Account | null) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(account: Account | null): void {
    this.current = account
    for (const listener of this.listeners) listener(account)
  }
}
