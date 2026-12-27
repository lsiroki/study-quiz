import type { TopicFile } from './files'
import { sortTopics } from './topics'
import { NotFoundError, type MaterialFile, type MaterialInput, type Store, type Topic } from './Store'

interface StoredMaterial extends MaterialFile {
  topicId: string
  data: Blob
}

/**
 * A `Store` held in memory, for development, tests and demos. JSON is stored serialised, so
 * callers get a fresh copy on every read, just as from Drive.
 */
export class MemoryStore implements Store {
  private readonly json = new Map<string, string>()
  private readonly material: StoredMaterial[] = []
  private nextId = 1
  private readonly now: () => Date

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date())
  }

  async readJson<T>(path: string): Promise<T | undefined> {
    const text = this.json.get(normalise(path))
    return text === undefined ? undefined : (JSON.parse(text) as T)
  }

  async writeJson(path: string, value: unknown): Promise<void> {
    this.json.set(normalise(path), JSON.stringify(value))
  }

  async delete(path: string): Promise<void> {
    const target = normalise(path)
    for (const key of [...this.json.keys()]) {
      if (key === target || key.startsWith(`${target}/`)) this.json.delete(key)
    }
    const [topicId, folder, uploadId] = target.split('/')
    for (let i = this.material.length - 1; i >= 0; i--) {
      const file = this.material[i]!
      const inTopic = file.topicId === topicId
      const matches =
        (inTopic && folder === undefined) ||
        (inTopic && folder === 'material' && (uploadId === undefined || file.uploadId === uploadId))
      if (matches) this.material.splice(i, 1)
    }
  }

  async listTopics(): Promise<Topic[]> {
    const topics: Topic[] = []
    for (const [key, text] of this.json) {
      const match = /^([^/]+)\/topic\.json$/.exec(key)
      if (!match) continue
      const file = JSON.parse(text) as TopicFile
      const { title, createdAt, todayAt } = file
      topics.push({ id: match[1]!, title, createdAt, ...(todayAt ? { todayAt } : {}) })
    }
    return sortTopics(topics)
  }

  async uploadMaterial(
    topicId: string,
    uploadId: string,
    files: MaterialInput[],
  ): Promise<MaterialFile[]> {
    const createdAt = this.now().toISOString()
    return files.map((input) => {
      const stored: StoredMaterial = {
        id: `m-${this.nextId++}`,
        name: input.name,
        mimeType: input.mimeType,
        size: input.data.size,
        uploadId,
        createdAt,
        topicId,
        data: input.data,
      }
      this.material.push(stored)
      return toMaterialFile(stored)
    })
  }

  async listMaterial(topicId: string): Promise<MaterialFile[]> {
    return this.material.filter((file) => file.topicId === topicId).map(toMaterialFile)
  }

  async readMaterial(topicId: string, fileId: string): Promise<Blob> {
    const file = this.material.find((m) => m.topicId === topicId && m.id === fileId)
    if (!file) throw new NotFoundError(`${topicId}/material/${fileId}`)
    return file.data
  }
}

function normalise(path: string): string {
  return path.split('/').filter(Boolean).join('/')
}

function toMaterialFile(stored: StoredMaterial): MaterialFile {
  const { id, name, mimeType, size, uploadId, createdAt } = stored
  return { id, name, mimeType, size, uploadId, createdAt }
}
