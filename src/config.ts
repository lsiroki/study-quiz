/**
 * Start-up configuration. Values come from Vite environment variables (`VITE_…`, set at build
 * time); none of them is secret.
 */
export const config = {
  /** The Google OAuth client ID (public by nature). Empty until the owner's Google setup (W1). */
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
  /**
   * The Gemini model; a config value, since Google renames them. `gemini-flash-latest` is
   * Google's alias for its newest Flash model; should a model be gone, `GeminiGenerator` takes
   * the best Flash model the key can use instead.
   */
  geminiModel: import.meta.env.VITE_GEMINI_MODEL ?? 'gemini-flash-latest',
} as const

/**
 * How the app runs:
 * - `demo`: `MemoryStore`, `FakeGenerator` and the sample data, with no Google configuration or
 *   with `?demo` in the URL (D-10);
 * - `google`: Google sign-in and the child's Drive;
 * - `fake-google`: the Google code against a simulated Google (account picker and Drive in this
 *   browser), with `?google=fake` on the development server only, to try sign-in, Drive and
 *   offline without an account (D-25).
 */
export type AppMode = 'demo' | 'google' | 'fake-google'

export function appMode(
  search: string,
  googleClientId: string = config.googleClientId,
  dev: boolean = import.meta.env.DEV,
): AppMode {
  const params = new URLSearchParams(search)
  if (params.has('demo')) return 'demo'
  if (dev && params.get('google') === 'fake') return 'fake-google'
  return googleClientId ? 'google' : 'demo'
}

/** Whether the app runs on the sample data (see `appMode`). */
export function isDemoMode(search: string, googleClientId: string = config.googleClientId): boolean {
  return appMode(search, googleClientId) === 'demo'
}
