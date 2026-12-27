/**
 * The key-value store behind `CachedStore`: IndexedDB in the browser (`IdbCacheDb`), a `Map` in
 * tests (`MemoryCacheDb`). Values are structured-cloned, so they come back as copies.
 */
export interface CacheDb {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
  keys(): Promise<string[]>
  /** Deletes everything, for good (signing out). */
  destroy(): Promise<void>
}

export class MemoryCacheDb implements CacheDb {
  readonly map = new Map<string, unknown>()

  async get<T>(key: string): Promise<T | undefined> {
    return this.map.has(key) ? structuredClone(this.map.get(key) as T) : undefined
  }

  async set(key: string, value: unknown): Promise<void> {
    this.map.set(key, structuredClone(value))
  }

  async delete(key: string): Promise<void> {
    this.map.delete(key)
  }

  async keys(): Promise<string[]> {
    return [...this.map.keys()]
  }

  async destroy(): Promise<void> {
    this.map.clear()
  }
}

const STORE = 'kv'

/** One IndexedDB database per account, with one object store of keys and values. */
export class IdbCacheDb implements CacheDb {
  private db: Promise<IDBDatabase> | null = null

  constructor(
    readonly name: string,
    private readonly factory: IDBFactory = indexedDB,
  ) {}

  async get<T>(key: string): Promise<T | undefined> {
    return (await this.run('readonly', (s) => s.get(key))) as T | undefined
  }

  async set(key: string, value: unknown): Promise<void> {
    await this.run('readwrite', (s) => s.put(value, key))
  }

  async delete(key: string): Promise<void> {
    await this.run('readwrite', (s) => s.delete(key))
  }

  async keys(): Promise<string[]> {
    return ((await this.run('readonly', (s) => s.getAllKeys())) as IDBValidKey[]).map(String)
  }

  async destroy(): Promise<void> {
    const open = this.db
    this.db = null
    if (open) (await open.catch(() => null))?.close()
    await request(this.factory.deleteDatabase(this.name))
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = this.factory.open(this.name, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => {
        const db = req.result
        // Another tab deleting this database (signing out) must not wait for this one.
        db.onversionchange = () => {
          db.close()
          this.db = null
        }
        resolve(db)
      }
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new Error(`IndexedDB ${this.name} is blocked`))
    })
    return this.db
  }

  private async run(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
    const db = await this.open()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error ?? req.error)
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
    })
  }
}

function request(req: IDBRequest | IDBOpenDBRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
  })
}
