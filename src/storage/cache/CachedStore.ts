import { AuthRequiredError } from '../../auth/Auth'
import type { TopicFile } from '../files'
import { OfflineError, type MaterialFile, type MaterialInput, type Store, type Topic } from '../Store'
import { sortTopics } from '../topics'
import type { CacheDb } from './CacheDb'

/** How the writes to Drive are getting on, for the UI. */
export type SyncState =
  /** Everything is in Drive. */
  | 'idle'
  /** Writing to Drive. */
  | 'syncing'
  /** No network: changes wait on this device. */
  | 'offline'
  /** Google needs a tap to give a new token: changes wait until the child connects. */
  | 'signin'
  /** Drive refused a write; it is tried again later. */
  | 'error'

export interface SyncStatus {
  state: SyncState
  /** Changes on this device not yet in Drive. */
  pending: number
}

/** The part of `CachedStore` the UI sees. */
export interface Sync {
  readonly status: SyncStatus
  onStatus(listener: (status: SyncStatus) => void): () => void
  /** Writes what is waiting to Drive; `true` once nothing is left. */
  flush(): Promise<boolean>
  /** Forgets which files are known to be up to date, so the next reads ask Drive again. */
  invalidate(): void
}

type Entry = { v: unknown } | { missing: true }
interface QueueEntry {
  seq: number
  op: 'write' | 'delete'
  path: string
}

const MISSING: Entry = { missing: true }
const key = {
  json: (path: string) => `json:${path}`,
  topics: 'list:topics',
  material: (topicId: string) => `list:material:${topicId}`,
  queue: 'queue',
}

export interface CachedStoreOptions {
  isOnline?: () => boolean
  /** A read that takes longer falls back to the cache. */
  readTimeoutMs?: number
  /** Pauses before trying a failed write again, growing with each failure. */
  retryMs?: number[]
}

/**
 * An IndexedDB cache in front of a `Store` (`DriveStore`), so the app works offline:
 * - **Reads** ask Drive the first time in a session and keep the answer; later reads come from the
 *   cache, since this device is then the only one writing. `invalidate` (when the app comes back to
 *   the foreground, the child may have used another device meanwhile) makes them ask again.
 *   Without a network, or while Google needs a tap, reads come from the cache.
 * - **Writes** go into the cache at once and into a queue, kept in IndexedDB, that is written to
 *   Drive in order, now or once the device is online (or connected) again. Of several writes to one
 *   file only the last is sent. The last write wins (D-6): a change made offline overwrites what
 *   another device wrote to the same file meanwhile.
 * - **Listing** topics and material asks Drive only after the queue is written; until then, and
 *   offline, the cached lists are kept up to date with this device's own changes.
 * Material files themselves are not cached: they are only needed online, to make questions.
 */
export class CachedStore implements Store, Sync {
  private queue: QueueEntry[] = []
  private seq = 0
  private inFlight: number | undefined
  private readonly fresh = new Set<string>()
  /** Bumped by every local change of a key, so a slower read from Drive does not overwrite it. */
  private readonly generation = new Map<string, number>()
  private deletes = 0
  private flushing: Promise<boolean> | null = null
  private failures = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private state: SyncState = 'idle'
  private snapshot: SyncStatus = { state: 'idle', pending: 0 }
  private closed = false
  private readonly listeners = new Set<(status: SyncStatus) => void>()
  private readonly ready: Promise<void>
  private readonly isOnline: () => boolean
  private readonly readTimeoutMs: number
  private readonly retryMs: number[]

  constructor(
    private readonly inner: Store,
    private readonly db: CacheDb,
    options: CachedStoreOptions = {},
  ) {
    this.isOnline = options.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false)
    this.readTimeoutMs = options.readTimeoutMs ?? 15_000
    this.retryMs = options.retryMs ?? [5_000, 30_000, 120_000, 300_000]
    this.ready = this.db.get<QueueEntry[]>(key.queue).then((queue) => {
      this.queue = queue ?? []
      this.seq = Math.max(0, ...this.queue.map((e) => e.seq))
      if (this.queue.length) {
        this.emit()
        void this.flush()
      }
    })
  }

  /** The same object until something changes (for React's `useSyncExternalStore`). */
  get status(): SyncStatus {
    return this.snapshot
  }

  onStatus(listener: (status: SyncStatus) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  invalidate(): void {
    this.fresh.clear()
  }

  /** Stops trying; the cache stays in IndexedDB (`CacheDb.destroy` removes it). */
  close(): void {
    this.closed = true
    clearTimeout(this.timer)
    this.listeners.clear()
  }

  async readJson<T>(path: string): Promise<T | undefined> {
    await this.ready
    const p = normalise(path)
    const k = key.json(p)
    if (this.fresh.has(k) || this.isPending(p)) return this.local<T>(p)
    const before = this.stamp(k)
    return this.fromDrive(
      k,
      () => this.inner.readJson<T>(p),
      async (value) => {
        if (this.stamp(k) !== before || this.isPending(p)) return { use: await this.local<T>(p) }
        await this.db.set(k, value === undefined ? MISSING : { v: value })
        return { use: value }
      },
      async () => {
        const entry = await this.db.get<Entry>(k)
        return entry ? { hit: true, value: 'v' in entry ? (entry.v as T) : undefined } : { hit: false }
      },
    )
  }

  async writeJson(path: string, value: unknown): Promise<void> {
    await this.ready
    const p = normalise(path)
    const k = key.json(p)
    await this.db.set(k, { v: value })
    this.touch(k)
    this.fresh.add(k)
    const topic = /^([^/]+)\/topic\.json$/.exec(p)?.[1]
    if (topic) {
      const { title, createdAt, todayAt } = value as TopicFile
      await this.changeList<Topic>(key.topics, (list) =>
        sortTopics([...list.filter((t) => t.id !== topic), { id: topic, title, createdAt, ...(todayAt ? { todayAt } : {}) }]),
      )
    }
    await this.enqueue('write', p)
  }

  async delete(path: string): Promise<void> {
    await this.ready
    const p = normalise(path)
    this.deletes++
    for (const k of await this.db.keys()) {
      if (k === key.json(p) || k.startsWith(key.json(`${p}/`))) {
        await this.db.set(k, MISSING)
        this.touch(k)
      }
    }
    const [topicId, folder, uploadId, ...rest] = p.split('/')
    if (folder === undefined || (folder === 'topic.json' && uploadId === undefined)) {
      await this.changeList<Topic>(key.topics, (list) => list.filter((t) => t.id !== topicId))
    }
    if (folder === undefined || (folder === 'material' && rest.length === 0)) {
      await this.changeList<MaterialFile>(key.material(topicId!), (list) =>
        uploadId === undefined ? [] : list.filter((m) => m.uploadId !== uploadId),
      )
    }
    await this.enqueue('delete', p)
  }

  async listTopics(): Promise<Topic[]> {
    return this.list(key.topics, () => this.inner.listTopics())
  }

  async uploadMaterial(topicId: string, uploadId: string, files: MaterialInput[]): Promise<MaterialFile[]> {
    await this.ready
    const stored = await this.inner.uploadMaterial(topicId, uploadId, files)
    await this.changeList<MaterialFile>(key.material(topicId), (list) => [...list, ...stored])
    return stored
  }

  async listMaterial(topicId: string): Promise<MaterialFile[]> {
    return this.list(key.material(topicId), () => this.inner.listMaterial(topicId))
  }

  readMaterial(topicId: string, fileId: string): Promise<Blob> {
    return this.inner.readMaterial(topicId, fileId)
  }

  flush(): Promise<boolean> {
    this.flushing ??= this.runFlush().finally(() => (this.flushing = null))
    return this.flushing
  }

  private async runFlush(): Promise<boolean> {
    await this.ready
    clearTimeout(this.timer)
    while (this.queue.length > 0 && !this.closed) {
      if (!this.isOnline()) return this.wait('offline')
      const entry = this.queue[0]!
      this.inFlight = entry.seq
      this.setState('syncing')
      try {
        if (entry.op === 'write') {
          const cached = await this.db.get<Entry>(key.json(entry.path))
          if (cached && 'v' in cached) await this.inner.writeJson(entry.path, cached.v)
        } else {
          await this.inner.delete(entry.path)
        }
        this.queue = this.queue.filter((e) => e.seq !== entry.seq)
        this.failures = 0
        await this.db.set(key.queue, this.queue)
        this.emit()
      } catch (error) {
        if (error instanceof AuthRequiredError) return this.wait('signin')
        if (error instanceof OfflineError) return this.wait('offline')
        console.error('Could not write to Drive', entry, error)
        this.failures++
        return this.wait('error')
      } finally {
        this.inFlight = undefined
      }
    }
    if (!this.closed) this.setState('idle')
    return this.queue.length === 0
  }

  /** Stops flushing for now and tries again later (also on `online` or a sign-in, see services). */
  private wait(state: SyncState): false {
    this.setState(state)
    const delay =
      state === 'error' ? this.retryMs[Math.min(this.failures - 1, this.retryMs.length - 1)]! : state === 'offline' ? 30_000 : undefined
    if (delay !== undefined && !this.closed) this.timer = setTimeout(() => void this.flush(), delay)
    return false
  }

  private async enqueue(op: QueueEntry['op'], path: string) {
    // Earlier writes this one makes pointless go (never the one being sent right now).
    this.queue = this.queue.filter(
      (e) => e.seq === this.inFlight || e.op !== 'write' || !(op === 'write' ? e.path === path : under(e.path, path)),
    )
    this.queue.push({ seq: ++this.seq, op, path })
    await this.db.set(key.queue, this.queue)
    this.emit()
    if (this.flushing) void this.flushing.then(() => this.flush())
    else void this.flush()
  }

  private isPending(path: string): boolean {
    return this.queue.some((e) => (e.op === 'write' ? e.path === path : under(path, e.path)))
  }

  private async local<T>(path: string): Promise<T | undefined> {
    const entry = await this.db.get<Entry>(key.json(path))
    return entry && 'v' in entry ? (entry.v as T) : undefined
  }

  private async list<T>(k: string, fetch: () => Promise<T[]>): Promise<T[]> {
    await this.ready
    const local = async () => {
      const cached = await this.db.get<T[]>(k)
      return cached ? { hit: true as const, value: cached } : { hit: false as const }
    }
    if (this.fresh.has(k)) return (await this.db.get<T[]>(k)) ?? []
    // Drive's list must already hold this device's changes.
    if (this.queue.length > 0 && this.isOnline()) await this.flush()
    if (this.queue.length > 0) {
      const cached = await local()
      if (cached.hit) return cached.value
    }
    const before = this.stamp(k)
    return this.fromDrive<T[]>(
      k,
      fetch,
      async (value) => {
        if (this.stamp(k) !== before || this.queue.length > 0) {
          const cached = await local()
          if (cached.hit) return { use: cached.value }
        }
        await this.db.set(k, value)
        return { use: value }
      },
      local,
    )
  }

  /**
   * Asks Drive and keeps the answer (`save` decides what to use if this device changed it
   * meanwhile); without a network or a token, or after the timeout, the cache answers instead.
   */
  private async fromDrive<T>(
    k: string,
    fetch: () => Promise<T>,
    save: (value: T) => Promise<{ use: T }>,
    cached: () => Promise<{ hit: true; value: T } | { hit: false }>,
  ): Promise<T> {
    let failure: unknown = new OfflineError()
    if (this.isOnline()) {
      try {
        const value = await withTimeout(fetch(), this.readTimeoutMs)
        const { use } = await save(value)
        this.fresh.add(k)
        if (this.state === 'offline' || this.state === 'signin') {
          if (this.queue.length > 0) void this.flush()
          else this.setState('idle')
        }
        return use
      } catch (error) {
        if (!(error instanceof OfflineError || error instanceof AuthRequiredError)) throw error
        failure = error
        if (error instanceof AuthRequiredError) this.setState('signin')
      }
    }
    const hit = await cached()
    if (hit.hit) return hit.value
    throw failure
  }

  private async changeList<T>(k: string, change: (list: T[]) => T[]) {
    const list = await this.db.get<T[]>(k)
    if (!list) return // never listed on this device: the next listing asks Drive
    await this.db.set(k, change(list))
    this.touch(k)
  }

  private touch(k: string) {
    this.generation.set(k, (this.generation.get(k) ?? 0) + 1)
  }

  private stamp(k: string): string {
    return `${this.generation.get(k) ?? 0}:${this.deletes}`
  }

  private setState(state: SyncState) {
    if (state === this.state) return
    this.state = state
    this.emit()
  }

  private emit() {
    const status = { state: this.state, pending: this.queue.length }
    if (status.state === this.snapshot.state && status.pending === this.snapshot.pending) return
    this.snapshot = status
    for (const listener of this.listeners) listener(status)
  }
}

function normalise(path: string): string {
  return path.split('/').filter(Boolean).join('/')
}

/** Whether `path` is `folder` or inside it. */
const under = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`)

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new OfflineError(`No answer within ${ms} ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}
