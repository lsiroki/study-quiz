import { GeneratorError, type QuestionGenerator } from '../ai/QuestionGenerator'
import { dropDuplicates } from '../quiz/duplicates'
import type { Question } from '../quiz/model'
import { SCHEDULE } from '../quiz/schedule'
import { SCHEMA_VERSION, paths, type QuestionsFile, type TopicFile } from '../storage/files'
import type { MaterialInput, Store } from '../storage/Store'
import { numberFiles } from './material'

/**
 * An upload from start to end (D-27): the topic made (or the material added to one), the files
 * saved to `<Topic>/material/<upload>/`, the questions generated from them and appended to
 * `questions.json`, and the topic made "Heute". The upload stays in the topic's `pending` list
 * until its questions are saved, so generating that failed (no key, the quota, no network) can be
 * tried again later from the saved material (`generatePending`).
 */
export interface UploadDeps {
  store: Store
  generator: QuestionGenerator
  now?: () => Date
  isOnline?: () => boolean
  /** Questions per upload (D-19). */
  count?: number
}

export type UploadTarget = { kind: 'new'; title: string } | { kind: 'existing'; topicId: string }

/** Where an upload is: saving the files, reading saved ones (a retry), generating, storing. */
export type UploadStep =
  | { step: 'saving'; done: number; total: number }
  | { step: 'reading' }
  | { step: 'generating'; part: number; parts: number; waitSeconds?: number }
  | { step: 'storing' }

export interface UploadResult {
  topicId: string
  title: string
  /** Questions added to the topic. */
  added: number
}

/**
 * Why an upload failed, with the generator's error (or another one) as `cause`. `saved` says
 * whether the material is in Drive, waiting for its questions; `topicId` is the topic it went to.
 */
export class UploadFailure extends Error {
  constructor(
    readonly cause: unknown,
    readonly saved: boolean,
    readonly topicId?: string,
  ) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'UploadFailure'
  }

  /** The generator's error code; a failure elsewhere (Drive) counts as `failed`, offline as `network`. */
  get code(): GeneratorError['code'] {
    if (this.cause instanceof GeneratorError) return this.cause.code
    if (this.cause instanceof Error && this.cause.name === 'OfflineError') return 'network'
    return 'failed'
  }
}

/** Folder names the app uses itself, which a topic must not take. */
const RESERVED = new Set(['settings', 'material'])

/** The folder name for a new topic: its title, made unique ("Brüche (2)"), without slashes. */
export function newTopicId(title: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((id) => id.toLocaleLowerCase('de')))
  const base = title.replace(/[/\\]+/g, '-').trim() || 'Thema'
  const free = (id: string) => !taken.has(id.toLocaleLowerCase('de')) && !RESERVED.has(id.toLocaleLowerCase('de'))
  if (free(base)) return base
  for (let n = 2; ; n++) if (free(`${base} (${n})`)) return `${base} (${n})`
}

/** An upload's folder name: when it was made, readable in Drive ("2026-12-27-143105"). */
export function newUploadId(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  )
}

export const defaults = (deps: UploadDeps) => ({
  now: deps.now ?? (() => new Date()),
  isOnline: deps.isOnline ?? (() => navigator.onLine !== false),
  count: deps.count ?? SCHEDULE.questionsPerUpload,
})

export async function readTopic(store: Store, topicId: string): Promise<TopicFile> {
  const file = await store.readJson<TopicFile>(paths.topic(topicId))
  if (!file) throw new Error(`No topic ${topicId}`)
  return file
}

/** Saves an upload's files and makes its questions. */
export async function uploadMaterial(
  deps: UploadDeps,
  target: UploadTarget,
  picked: MaterialInput[],
  onStep: (step: UploadStep) => void = () => {},
): Promise<UploadResult> {
  const { store, generator } = deps
  const { now, isOnline } = defaults(deps)
  const existingId = target.kind === 'existing' ? target.topicId : undefined
  if (!isOnline()) throw new UploadFailure(new GeneratorError('network', 'Offline'), false, existingId)
  try {
    await generator.checkReady()
  } catch (error) {
    throw new UploadFailure(error, false, existingId)
  }

  const files = numberFiles(picked)
  const uploadId = newUploadId(now())
  let topicId = existingId
  let title: string
  let created = false
  try {
    if (target.kind === 'new') {
      title = target.title
      topicId = newTopicId(title, (await store.listTopics()).map((t) => t.id))
      const file: TopicFile = { version: SCHEMA_VERSION, title, createdAt: now().toISOString(), pending: [uploadId] }
      await store.writeJson(paths.topic(topicId), file)
      created = true
    } else {
      const file = await readTopic(store, target.topicId)
      title = file.title
      await store.writeJson(paths.topic(target.topicId), {
        ...file,
        version: SCHEMA_VERSION,
        pending: [...(file.pending ?? []), uploadId],
      })
    }
    onStep({ step: 'saving', done: 0, total: files.length })
    for (const [i, file] of files.entries()) {
      await store.uploadMaterial(topicId!, uploadId, [file])
      onStep({ step: 'saving', done: i + 1, total: files.length })
    }
  } catch (error) {
    console.error('Could not save the material', error)
    if (topicId) await undoUpload(store, topicId, uploadId, created)
    throw new UploadFailure(error, false, created ? undefined : topicId)
  }

  try {
    const added = await generateFor(deps, topicId!, title, uploadId, files, onStep)
    return { topicId: topicId!, title, added }
  } catch (error) {
    throw new UploadFailure(error, true, topicId)
  }
}

/** What a failed save left behind goes again, as far as Drive can be reached. */
async function undoUpload(store: Store, topicId: string, uploadId: string, created: boolean) {
  try {
    if (created) {
      await store.delete(topicId)
      return
    }
    await store.delete(`${topicId}/material/${uploadId}`)
    const file = await readTopic(store, topicId)
    await store.writeJson(paths.topic(topicId), { ...file, pending: (file.pending ?? []).filter((id) => id !== uploadId) })
  } catch (error) {
    console.error('Could not undo the upload', error)
  }
}

/**
 * Makes the questions of a topic's uploads that have none yet, from their saved material, as
 * on a retry after a failed upload.
 */
export async function generatePending(
  deps: UploadDeps,
  topicId: string,
  onStep: (step: UploadStep) => void = () => {},
): Promise<UploadResult> {
  const { store, generator } = deps
  const { isOnline } = defaults(deps)
  try {
    if (!isOnline()) throw new GeneratorError('network', 'Offline')
    await generator.checkReady()
    const topic = await readTopic(store, topicId)
    const pending = topic.pending ?? []
    let added = 0
    if (pending.length === 0) return { topicId, title: topic.title, added }
    onStep({ step: 'reading' })
    const material = await store.listMaterial(topicId)
    for (const uploadId of pending) {
      const files = material.filter((m) => m.uploadId === uploadId).sort((a, b) => a.name.localeCompare(b.name))
      const inputs: MaterialInput[] = await Promise.all(
        files.map(async (m) => ({ name: m.name, mimeType: m.mimeType, data: await store.readMaterial(topicId, m.id) })),
      )
      if (inputs.length === 0) {
        // Nothing of it reached Drive: there is nothing to make questions from.
        await dropPending(store, topicId, uploadId)
        continue
      }
      added += await generateFor(deps, topicId, topic.title, uploadId, inputs, onStep)
    }
    return { topicId, title: topic.title, added }
  } catch (error) {
    throw new UploadFailure(error, true, topicId)
  }
}

async function dropPending(store: Store, topicId: string, uploadId: string) {
  const file = await readTopic(store, topicId)
  await store.writeJson(paths.topic(topicId), {
    ...file,
    pending: (file.pending ?? []).filter((id) => id !== uploadId),
  })
}

/** How `generateFor` treats the topic: an upload makes it "Heute", a top-up leaves it as it is. */
export interface GenerateForOptions {
  makeToday?: boolean
  /** A top-up (W9): the prompt asks for what the existing questions leave out. */
  topUp?: boolean
}

/**
 * Generates one upload's questions, appends those that do not repeat a question of the bank
 * (`dropDuplicates`, D-28) to `questions.json`, takes the upload off the topic's `pending` list
 * and makes the topic "Heute" (unless `makeToday` is false). Returns how many were added.
 */
export async function generateFor(
  deps: UploadDeps,
  topicId: string,
  title: string,
  uploadId: string,
  material: MaterialInput[],
  onStep: (step: UploadStep) => void,
  options: GenerateForOptions = {},
): Promise<number> {
  const { store, generator } = deps
  const { now, count } = defaults(deps)
  const { makeToday = true, topUp = false } = options
  const before = await store.readJson<QuestionsFile>(paths.questions(topicId))
  const made = await generator.generate(
    { topicTitle: title, uploadId, material, existing: before?.questions ?? [], count, ...(topUp ? { topUp } : {}) },
    { onProgress: (p) => onStep({ step: 'generating', ...p }) },
  )
  onStep({ step: 'storing' })
  // Read again: generating takes a while, and another device may have added questions meanwhile.
  const current = (await store.readJson<QuestionsFile>(paths.questions(topicId)))?.questions ?? []
  const ids = new Set(current.map((q) => q.id))
  const { kept, dropped } = dropDuplicates(
    made.filter((q) => !ids.has(q.id)),
    current,
  )
  if (dropped.length > 0) console.warn('Questions repeating the bank, dropped', dropped)
  if (kept.length === 0) throw new GeneratorError('invalid-response', 'Every new question repeats one there is already')
  const added: Question[] = kept
  const bank: QuestionsFile = { version: SCHEMA_VERSION, questions: [...current, ...added] }
  await store.writeJson(paths.questions(topicId), bank)

  const topic = await readTopic(store, topicId)
  const pending = (topic.pending ?? []).filter((id) => id !== uploadId)
  const next: TopicFile = { ...topic, version: SCHEMA_VERSION, ...(makeToday ? { todayAt: now().toISOString() } : {}) }
  if (pending.length > 0) next.pending = pending
  else delete next.pending
  if (makeToday || pending.length !== (topic.pending ?? []).length) await store.writeJson(paths.topic(topicId), next)
  return added.length
}
