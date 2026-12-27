import { SCHEMA_VERSION, paths, type GeminiKeyFile } from './files'
import type { Store } from './Store'

/**
 * A copy of the Gemini key on the device (D-3): `localStorage` with Google, so the key is there
 * offline and before Drive answers; in memory in demo mode and tests.
 */
export interface KeyCopy {
  get(): string | undefined
  set(key: string): void
  remove(): void
}

export function memoryKeyCopy(): KeyCopy {
  let key: string | undefined
  return {
    get: () => key,
    set: (value) => void (key = value),
    remove: () => void (key = undefined),
  }
}

/** The copy in `localStorage`, one per account, so another child signing in here does not get it. */
export function localKeyCopy(email: string, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage): KeyCopy {
  const name = `study-quiz:gemini-key:${email}`
  return {
    get: () => storage.getItem(name) ?? undefined,
    set: (value) => storage.setItem(name, value),
    remove: () => storage.removeItem(name),
  }
}

/**
 * The Gemini API key from `settings/gemini-key.json` in the child's folder (D-3), set in the
 * parent area. The device keeps a copy, which answers when Drive cannot.
 */
export async function readGeminiKey(store: Store, copy?: KeyCopy): Promise<string | undefined> {
  let file: Partial<GeminiKeyFile> | undefined
  try {
    file = await store.readJson<Partial<GeminiKeyFile>>(paths.geminiKey)
  } catch (error) {
    const kept = copy?.get()
    if (kept) return kept
    throw error
  }
  const key = typeof file?.key === 'string' && file.key ? file.key : undefined
  if (key) copy?.set(key)
  else copy?.remove() // removed on another device
  return key
}

export async function writeGeminiKey(store: Store, key: string, copy?: KeyCopy): Promise<void> {
  const file: GeminiKeyFile = { version: SCHEMA_VERSION, key: key.trim() }
  await store.writeJson(paths.geminiKey, file)
  copy?.set(file.key)
}

export async function removeGeminiKey(store: Store, copy?: KeyCopy): Promise<void> {
  await store.delete(paths.geminiKey)
  copy?.remove()
}

/** The key as the parent area shows it once saved: only its last four characters. */
export const maskKey = (key: string): string => `…${key.slice(-4)}`
