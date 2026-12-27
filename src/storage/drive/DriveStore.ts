import type { TopicFile } from '../files'
import { NotFoundError, type MaterialFile, type MaterialInput, type Store, type Topic } from '../Store'
import { sortTopics } from '../topics'
import { FOLDER_MIME, quote, type DriveApi, type DriveFile } from './DriveApi'

/** The app's folder in the child's My Drive (D-20). */
export const APP_FOLDER = 'Study Quiz'

const JSON_MIME = 'application/json'

/** How old the file index may be before a missing path makes it look again. */
const INDEX_MAX_AGE_MS = 5_000

interface Index {
  at: number
  byId: Map<string, DriveFile>
  children: Map<string, DriveFile[]>
}

/**
 * A `Store` in the signed-in child's Drive, under `Study Quiz/` in My Drive (D-20). With the
 * `drive.file` scope the app sees exactly the files it created in this account, so one listing
 * of everything it can see gives the whole folder tree; paths are resolved against that index,
 * which is listed again when a path is missing from it (another device may have made the file)
 * and before topics or material are listed. The folder is found by name on another device, the
 * oldest if there are several (two devices signing in for the first time at once). Deleting moves
 * to Drive's bin, where it can be restored for 30 days.
 */
export class DriveStore implements Store {
  private rootId: Promise<string> | null = null
  private index: Promise<Index> | null = null
  private indexAt = 0
  private readonly locks = new Map<string, Promise<unknown>>()
  private readonly now: () => number

  constructor(
    private readonly api: DriveApi,
    options: { now?: () => number } = {},
  ) {
    this.now = options.now ?? (() => Date.now())
  }

  async readJson<T>(path: string): Promise<T | undefined> {
    const file = await this.find(segments(path))
    if (!file) return undefined
    try {
      const text = await (await this.api.download(file.id)).text()
      return text.trim() ? (JSON.parse(text) as T) : undefined
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error
      this.lost() // deleted on another device
      return undefined
    }
  }

  writeJson(path: string, value: unknown): Promise<void> {
    const parts = segments(path)
    return this.lock(parts.join('/'), async () => {
      const content = JSON.stringify(value, null, 2)
      const existing = await this.find(parts)
      if (existing) {
        try {
          this.remember(await this.api.updateContent(existing.id, content, JSON_MIME))
          return
        } catch (error) {
          if (!(error instanceof NotFoundError)) throw error
          this.lost() // deleted on another device: create it again
        }
      }
      const parentId = await this.ensureFolder(parts.slice(0, -1))
      this.remember(await this.api.createFile({ name: parts.at(-1)!, parentId, mimeType: JSON_MIME }, content))
    })
  }

  async delete(path: string): Promise<void> {
    const file = await this.find(segments(path))
    if (!file) return
    try {
      await this.api.trash(file.id)
      this.forget(file.id)
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error
      this.lost()
    }
  }

  async listTopics(): Promise<Topic[]> {
    const index = await this.loadIndex(0)
    const root = await this.root()
    const folders = (index.children.get(root) ?? []).filter((f) => f.mimeType === FOLDER_MIME)
    const topics = await Promise.all(
      folders.map(async (folder): Promise<Topic | undefined> => {
        const file = newest(index.children.get(folder.id)?.filter((f) => f.name === 'topic.json'))
        if (!file) return undefined
        const topic = await this.readById<TopicFile>(file.id)
        if (!topic) return undefined
        const { title, createdAt, todayAt } = topic
        return { id: folder.name, title, createdAt, ...(todayAt ? { todayAt } : {}) }
      }),
    )
    return sortTopics(topics.filter((t): t is Topic => !!t))
  }

  async uploadMaterial(topicId: string, uploadId: string, files: MaterialInput[]): Promise<MaterialFile[]> {
    const folderId = await this.lock(`${topicId}/material/${uploadId}`, () =>
      this.ensureFolder([topicId, 'material', uploadId]),
    )
    const stored: MaterialFile[] = []
    for (const input of files) {
      const file = await this.api.createFile({ name: input.name, parentId: folderId, mimeType: input.mimeType }, input.data)
      this.remember(file)
      stored.push(toMaterial(file, uploadId, input))
    }
    return stored
  }

  async listMaterial(topicId: string): Promise<MaterialFile[]> {
    const index = await this.loadIndex(INDEX_MAX_AGE_MS)
    const material = await this.find([topicId, 'material'], false)
    if (!material) return []
    const uploads = (index.children.get(material.id) ?? [])
      .filter((f) => f.mimeType === FOLDER_MIME)
      .sort(byCreated)
    return uploads.flatMap((upload) =>
      (index.children.get(upload.id) ?? [])
        .filter((f) => f.mimeType !== FOLDER_MIME)
        .sort(byCreated)
        .map((f) => toMaterial(f, upload.name)),
    )
  }

  async readMaterial(topicId: string, fileId: string): Promise<Blob> {
    const inTopic = async (fresh: boolean) => {
      const index = await this.loadIndex(fresh ? 0 : Infinity)
      const topic = await this.find([topicId], false)
      let file = index.byId.get(fileId)
      for (let up = 0; file && up < 3; up++) file = index.byId.get(file.parents?.[0] ?? '')
      return !!topic && file?.id === topic.id
    }
    if (!(await inTopic(false)) && !(await inTopic(true))) throw new NotFoundError(`${topicId}/material/${fileId}`)
    try {
      return await (await this.api.download(fileId)).blob()
    } catch (error) {
      if (error instanceof NotFoundError) this.lost()
      throw error
    }
  }

  /** `Study Quiz/` in My Drive: found by name, or created on the child's first sign-in. */
  private root(): Promise<string> {
    this.rootId ??= (async () => {
      const found = await this.api.list(
        `name = ${quote(APP_FOLDER)} and mimeType = ${quote(FOLDER_MIME)} and 'root' in parents and trashed = false`,
      )
      const oldest = [...found].sort(byCreated)[0]
      if (oldest) return oldest.id
      const created = await this.api.createFolder(APP_FOLDER)
      this.remember(created)
      return created.id
    })().catch((error: unknown) => {
      this.rootId = null
      throw error
    })
    return this.rootId
  }

  /** Everything the app can see in this Drive (not in the bin), by id and by parent. */
  private loadIndex(maxAgeMs: number): Promise<Index> {
    if (!this.index || this.now() - this.indexAt > maxAgeMs) {
      this.indexAt = this.now()
      const loading = Promise.all([this.root(), this.api.list('trashed = false')]).then(([, files]) => {
        const index: Index = { at: this.now(), byId: new Map(), children: new Map() }
        for (const file of files) addToIndex(index, file)
        return index
      })
      this.index = loading
      loading.catch(() => {
        if (this.index === loading) {
          this.index = null
          this.indexAt = 0
        }
      })
    }
    return this.index
  }

  /** The file or folder at a path, looking again in Drive (once) when it is not in the index. */
  private async find(parts: string[], lookAgain = true): Promise<DriveFile | undefined> {
    const root = await this.root()
    const walk = (index: Index) => {
      let file: DriveFile | undefined
      let parent = root
      for (const [i, name] of parts.entries()) {
        const matches = index.children.get(parent)?.filter((f) => f.name === name)
        const last = i === parts.length - 1
        file = last ? (pickFolder(matches) ?? newest(matches)) : pickFolder(matches)
        if (!file) return undefined
        parent = file.id
      }
      return file
    }
    const found = walk(await this.loadIndex(Infinity))
    if (found || !lookAgain) return found
    return walk(await this.loadIndex(INDEX_MAX_AGE_MS))
  }

  /** The folder at a path, creating what is missing of it. */
  private async ensureFolder(parts: string[]): Promise<string> {
    let parent = await this.root()
    for (let i = 0; i < parts.length; i++) {
      const existing = await this.find(parts.slice(0, i + 1))
      if (existing?.mimeType === FOLDER_MIME) {
        parent = existing.id
        continue
      }
      const parentId = parent
      parent = await this.lock(`folder:${parts.slice(0, i + 1).join('/')}`, async () => {
        const again = await this.find(parts.slice(0, i + 1), false)
        if (again?.mimeType === FOLDER_MIME) return again.id
        const created = await this.api.createFolder(parts[i]!, parentId)
        this.remember(created)
        return created.id
      })
    }
    return parent
  }

  private async readById<T>(id: string): Promise<T | undefined> {
    try {
      const text = await (await this.api.download(id)).text()
      return text.trim() ? (JSON.parse(text) as T) : undefined
    } catch (error) {
      if (error instanceof SyntaxError) return undefined
      if (!(error instanceof NotFoundError)) throw error
      this.lost()
      return undefined
    }
  }

  /** Drive no longer has a file the index knows (another device deleted it): list again next time. */
  private lost() {
    this.index = null
    this.indexAt = 0
  }

  /** Adds a file Drive just gave back to the index (the next listing would have it too). */
  private remember(file: DriveFile) {
    void this.index?.then((index) => addToIndex(index, file), () => {})
  }

  private forget(id: string) {
    void this.index?.then(
      (index) => {
        const drop = (fileId: string) => {
          const file = index.byId.get(fileId)
          if (!file) return
          for (const child of index.children.get(fileId) ?? []) drop(child.id)
          index.children.delete(fileId)
          index.byId.delete(fileId)
          for (const parent of file.parents ?? []) {
            index.children.set(parent, (index.children.get(parent) ?? []).filter((f) => f.id !== fileId))
          }
        }
        drop(id)
      },
      () => {},
    )
  }

  /** Runs `fn` after any earlier call for the same key, so two writes never both create a file. */
  private lock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const before = this.locks.get(key) ?? Promise.resolve()
    const run = before.then(fn, fn)
    const settled = run.catch(() => {})
    this.locks.set(key, settled)
    void settled.then(() => {
      if (this.locks.get(key) === settled) this.locks.delete(key)
    })
    return run
  }
}

function segments(path: string): string[] {
  const parts = path.split('/').filter(Boolean)
  if (parts.length === 0) throw new Error(`Empty path: ${path}`)
  return parts
}

function addToIndex(index: Index, file: DriveFile) {
  const old = index.byId.get(file.id)
  index.byId.set(file.id, { ...old, ...file })
  if (old) return
  for (const parent of file.parents ?? []) {
    index.children.set(parent, [...(index.children.get(parent) ?? []), file])
  }
}

const byCreated = (a: DriveFile, b: DriveFile) => (a.createdTime ?? '').localeCompare(b.createdTime ?? '')

/** Of several folders with one name, the oldest: the one every device picks. */
const pickFolder = (files: DriveFile[] | undefined) =>
  files?.filter((f) => f.mimeType === FOLDER_MIME).sort(byCreated)[0]

/** Of several files with one name, the one changed last. */
const newest = (files: DriveFile[] | undefined) =>
  files
    ?.filter((f) => f.mimeType !== FOLDER_MIME)
    .sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''))[0]

function toMaterial(file: DriveFile, uploadId: string, input?: MaterialInput): MaterialFile {
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size !== undefined ? Number(file.size) : (input?.data.size ?? 0),
    uploadId,
    createdAt: file.createdTime ?? new Date().toISOString(),
  }
}
