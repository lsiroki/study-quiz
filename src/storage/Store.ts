/**
 * Everything the app keeps lives behind this interface: `DriveStore` puts it in the signed-in
 * child's `Study Quiz/` Drive folder, `MemoryStore` keeps it in memory for development, tests and
 * demos. Paths are relative to the app's folder, with `/` as separator (see `files.ts`).
 */
export interface Topic {
  /** The topic's folder name. */
  id: string
  title: string
  createdAt: string
  /** When the parent made it "Heute" (see `TopicFile`). */
  todayAt?: string
  /** Uploads whose questions are not made yet (see `TopicFile`). */
  pending?: string[]
}

/** A material file to upload: a scaled photo or a PDF. */
export interface MaterialInput {
  name: string
  mimeType: string
  data: Blob
}

export interface MaterialFile {
  id: string
  name: string
  mimeType: string
  size: number
  /** The upload this file belongs to (one subfolder of `material/` per upload). */
  uploadId: string
  createdAt: string
}

export interface Store {
  /** Reads and parses a JSON file; `undefined` when it does not exist. */
  readJson<T>(path: string): Promise<T | undefined>
  /** Writes a JSON file, creating it (and its folders) if needed. */
  writeJson(path: string, value: unknown): Promise<void>
  /** Deletes a file or a folder with everything in it; does nothing when it does not exist. */
  delete(path: string): Promise<void>
  /** Every folder with a `topic.json`, "Heute" first, then newest first (`sortTopics`). */
  listTopics(): Promise<Topic[]>
  /** Saves the files of one upload to `<topic>/material/<uploadId>/`. */
  uploadMaterial(topicId: string, uploadId: string, files: MaterialInput[]): Promise<MaterialFile[]>
  /** Every material file of a topic, oldest upload first. */
  listMaterial(topicId: string): Promise<MaterialFile[]>
  readMaterial(topicId: string, fileId: string): Promise<Blob>
}

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`Not found: ${what}`)
    this.name = 'NotFoundError'
  }
}

/** Drive could not be reached: no network. What the cache has is used instead. */
export class OfflineError extends Error {
  constructor(message = 'Offline') {
    super(message)
    this.name = 'OfflineError'
  }
}
