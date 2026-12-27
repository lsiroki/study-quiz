/**
 * Start-up configuration. Values come from Vite environment variables (`VITE_…`, set at build
 * time); none of them is secret.
 */
export const config = {
  /** The Google OAuth client ID (public by nature). Empty until the owner's Google setup (W1). */
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
  /** The Gemini model; a config value, since Google renames them. */
  geminiModel: import.meta.env.VITE_GEMINI_MODEL ?? 'gemini-2.5-flash',
} as const

/**
 * Demo mode runs on `MemoryStore`, `FakeGenerator` and the sample data: with no Google
 * configuration, or with `?demo` in the URL.
 */
export function isDemoMode(search: string, googleClientId: string = config.googleClientId): boolean {
  return googleClientId === '' || new URLSearchParams(search).has('demo')
}
