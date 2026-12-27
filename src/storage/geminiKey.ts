import { SCHEMA_VERSION, paths, type GeminiKeyFile } from './files'
import type { Store } from './Store'

/**
 * The Gemini API key in the child's folder (D-3), set in the parent area. W7 adds the copy in
 * `localStorage` for offline use.
 */
export async function readGeminiKey(store: Store): Promise<string | undefined> {
  const file = await store.readJson<Partial<GeminiKeyFile>>(paths.geminiKey)
  return typeof file?.key === 'string' && file.key ? file.key : undefined
}

export function writeGeminiKey(store: Store, key: string): Promise<void> {
  const file: GeminiKeyFile = { version: SCHEMA_VERSION, key: key.trim() }
  return store.writeJson(paths.geminiKey, file)
}

export const removeGeminiKey = (store: Store): Promise<void> => store.delete(paths.geminiKey)

/** The key as the parent area shows it once saved: only its last four characters. */
export const maskKey = (key: string): string => `…${key.slice(-4)}`
