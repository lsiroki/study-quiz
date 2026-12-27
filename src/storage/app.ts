import { SCHEMA_VERSION, paths, type AppFile, type Child } from './files'
import type { Store } from './Store'

/** `app.json`; an empty one (no children, no PIN) before the parent area first writes it. */
export async function readApp(store: Store): Promise<AppFile> {
  const file = await store.readJson<Partial<AppFile>>(paths.app)
  return { version: SCHEMA_VERSION, children: file?.children ?? [], ...(file?.pin ? { pin: file.pin } : {}) }
}

/** Reads `app.json`, changes it and writes it back; returns what was written. */
export async function updateApp(store: Store, change: (app: AppFile) => AppFile): Promise<AppFile> {
  const app = change(await readApp(store))
  await store.writeJson(paths.app, app)
  return app
}

/** Adds the child, or changes the one with its id. */
export const saveChild = (store: Store, child: Child) =>
  updateApp(store, (app) => ({
    ...app,
    children: app.children.some((c) => c.id === child.id)
      ? app.children.map((c) => (c.id === child.id ? { ...c, ...child } : c))
      : [...app.children, child],
  }))

/** The longest name a child's profile may have. */
export const CHILD_NAME_MAX = 20

/** A name as the parent enters it; `undefined` when it is empty or too long. */
export function childName(name: string): string | undefined {
  const trimmed = name.trim().replace(/\s+/g, ' ')
  return trimmed && trimmed.length <= CHILD_NAME_MAX ? trimmed : undefined
}

export const newChildId = (): string => `kind-${crypto.randomUUID().slice(0, 8)}`
