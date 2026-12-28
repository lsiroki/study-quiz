import { GeneratorError, type GeneratorErrorCode } from '../ai/QuestionGenerator'
import { toDay } from '../quiz/day'
import { needsTopUp, TOP_UP_COUNT } from '../quiz/mastery'
import { askedQuestions } from '../quiz/review'
import { paths, type QuestionsFile } from '../storage/files'
import { readProgress } from '../storage/progress'
import type { MaterialInput } from '../storage/Store'
import {
  defaults,
  generateFor,
  newUploadId,
  readTopic,
  UploadFailure,
  type UploadDeps,
  type UploadResult,
  type UploadStep,
} from './upload'

/**
 * Topping a topic's question bank up (W9, D-28): about 30 new questions from all of the topic's
 * saved material, Gemini told every question the topic has, the result checked for repeats
 * before it is appended. "Neue Fragen erzeugen" in the parent area runs it on demand; on the
 * child's device it runs by itself, in the background, for each topic the child needs it for
 * (`needsTopUp`), one at a time, and after a failure (the quota used up, say) it pauses quietly
 * and tries again later.
 */

/** The id new questions of a top-up carry as their `upload`: "topup-2026-12-28-143105". */
export const topUpId = (now: Date) => `topup-${newUploadId(now)}`

/** Makes about 30 new questions for a topic from its saved material and appends them. */
export async function topUpTopic(
  deps: UploadDeps,
  topicId: string,
  onStep: (step: UploadStep) => void = () => {},
): Promise<UploadResult> {
  const { store, generator } = deps
  const { isOnline, now } = defaults(deps)
  const count = deps.count ?? TOP_UP_COUNT
  try {
    if (!isOnline()) throw new GeneratorError('network', 'Offline')
    await generator.checkReady()
    const topic = await readTopic(store, topicId)
    onStep({ step: 'reading' })
    // Oldest upload first, each in its order.
    const files = await store.listMaterial(topicId)
    if (files.length === 0) throw new GeneratorError('no-material', 'No material saved for the topic')
    const material: MaterialInput[] = await Promise.all(
      files.map(async (m) => ({ name: m.name, mimeType: m.mimeType, data: await store.readMaterial(topicId, m.id) })),
    )
    const added = await generateFor({ ...deps, count }, topicId, topic.title, topUpId(now()), material, onStep, {
      makeToday: false,
      topUp: true,
    })
    return { topicId, title: topic.title, added }
  } catch (error) {
    throw new UploadFailure(error, false, topicId)
  }
}

/** Why the automatic top-up waits, and until when (ISO timestamp). */
export interface TopUpPauseEntry {
  until: string
  reason: GeneratorErrorCode
}

/**
 * Where the device keeps the automatic top-up's pause: `localStorage`, one per account, with
 * Google; in memory in demo mode and tests.
 */
export interface TopUpPause {
  get(): TopUpPauseEntry | undefined
  set(entry: TopUpPauseEntry | undefined): void
}

export function memoryTopUpPause(): TopUpPause {
  let entry: TopUpPauseEntry | undefined
  return { get: () => entry, set: (next) => void (entry = next) }
}

export function localTopUpPause(
  email: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage,
): TopUpPause {
  const name = `study-quiz:top-up-pause:${email}`
  return {
    get: () => {
      try {
        const entry = JSON.parse(storage.getItem(name) ?? 'null') as TopUpPauseEntry | null
        return entry && typeof entry.until === 'string' ? entry : undefined
      } catch {
        return undefined
      }
    },
    set: (entry) => (entry ? storage.setItem(name, JSON.stringify(entry)) : storage.removeItem(name)),
  }
}

const HOUR = 60 * 60 * 1000

/**
 * How long the automatic top-up waits after a failure, before it tries again. The free day's
 * quota comes back at Google's midnight (Pacific time), so trying every two hours finds it soon
 * after; a request Gemini refuses for the quota costs nothing. Without a key or material, or
 * offline, nothing was asked, and the next chance (the next visit of the home screen, the device
 * online again) tries again.
 */
export const PAUSE_MS: Partial<Record<GeneratorErrorCode, number>> = {
  quota: 2 * HOUR,
  'bad-key': 6 * HOUR,
  unavailable: HOUR,
  'invalid-response': 6 * HOUR,
  'too-large': 24 * HOUR,
  failed: HOUR,
  network: 15 * 60 * 1000,
}

export interface AutoTopUpDeps extends UploadDeps {
  pause: TopUpPause
}

/** What an automatic top-up run did: the topics topped up, and the pause it ended in, if any. */
export interface AutoTopUpRun {
  childId: string
  added: UploadResult[]
  paused?: TopUpPauseEntry
}

/**
 * Tops up, one after the other, every topic the child needs it for (`needsTopUp`), "Heute"
 * first. Topics still waiting for an upload's questions are left to that. A failure that would
 * fail the same way for the next topic (the quota, the key, Gemini down) pauses the run; a topic
 * without material is skipped.
 */
export async function autoTopUp(deps: AutoTopUpDeps, childId: string): Promise<AutoTopUpRun> {
  const { store, pause } = deps
  const { now, isOnline } = defaults(deps)
  const run: AutoTopUpRun = { childId, added: [] }
  const paused = pause.get()
  if (paused && paused.until > now().toISOString()) return { ...run, paused }
  if (!isOnline()) return run
  try {
    await deps.generator.checkReady()
  } catch {
    return run // no key yet: nothing to do until the parent sets one
  }

  for (const topic of await store.listTopics()) {
    if (topic.pending?.length) continue
    const [bank, progress] = await Promise.all([
      store.readJson<QuestionsFile>(paths.questions(topic.id)),
      readProgress(store, topic.id, childId),
    ])
    if (!needsTopUp(askedQuestions(bank?.questions ?? []), progress, { today: toDay(now()) })) continue
    try {
      run.added.push(await topUpTopic(deps, topic.id))
      pause.set(undefined)
    } catch (error) {
      const code = error instanceof UploadFailure ? error.code : 'failed'
      console.warn(`Automatic top-up of ${topic.id} failed`, error)
      if (code === 'no-material' || code === 'no-key') continue
      const ms = PAUSE_MS[code] ?? HOUR
      const entry = { until: new Date(now().getTime() + ms).toISOString(), reason: code }
      pause.set(entry)
      return { ...run, paused: entry }
    }
  }
  return run
}

const running = new WeakMap<object, Promise<AutoTopUpRun>>()

/**
 * `autoTopUp` once at a time per store: a call while a run is under way gets that run. With the
 * Web Locks API, also once at a time across the app's tabs; another tab's run makes this one do
 * nothing.
 */
export function runAutoTopUp(deps: AutoTopUpDeps, childId: string): Promise<AutoTopUpRun> {
  const current = running.get(deps.store)
  if (current) return current
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  const work = locks
    ? locks.request('study-quiz:top-up', { ifAvailable: true }, (lock) =>
        lock ? autoTopUp(deps, childId) : { childId, added: [] },
      )
    : autoTopUp(deps, childId)
  const promise = Promise.resolve(work).finally(() => running.delete(deps.store))
  running.set(deps.store, promise)
  return promise
}
