import { dropDuplicates } from '../quiz/duplicates'
import type { Question } from '../quiz/model'
import { validateQuestions } from '../quiz/validate'
import type { MaterialInput } from '../storage/Store'
import { MAX_BATCH_BYTES, planBatches } from './batches'
import { buildPrompt, fileLabels, RESPONSE_SCHEMA, toQuestionInputs } from './prompt'
import {
  GeneratorError,
  type GenerateOptions,
  type GenerateRequest,
  type QuestionGenerator,
} from './QuestionGenerator'

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'

export interface GeminiOptions {
  /** The key from the child's folder (D-3); `undefined` when none is set. */
  getKey: () => Promise<string | undefined>
  model: string
  fetch?: typeof fetch
  now?: () => Date
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  isOnline?: () => boolean
  /** Pauses before the next try after a server error or a lost connection. */
  retryMs?: number[]
  /** The longest wait a rate limit may ask for before giving up with `quota`. */
  maxWaitMs?: number
  maxBatchBytes?: number
}

/** A file inline in a request: base64, as Gemini takes it. */
async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason as Error)
    })
  })

interface GeminiError {
  error?: { code?: number; status?: string; message?: string; details?: { '@type'?: string; reason?: string; retryDelay?: string }[] }
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
}

/**
 * Questions from Gemini (D-27): the photos and PDFs go inline with the German prompt, the answer
 * comes as JSON after `RESPONSE_SCHEMA` and is validated; an upload larger than a request takes
 * is sent in parts, one after the other (the free tier allows about 10 requests a minute), each
 * part told the questions the earlier ones made. Server errors and a lost connection are tried
 * again after a pause, a rate limit after the wait Gemini asks for (up to `maxWaitMs`); what
 * still fails ends in a `GeneratorError` whose code the UI turns into a friendly German message.
 */
export class GeminiGenerator implements QuestionGenerator {
  private readonly fetch: typeof fetch
  private readonly now: () => Date
  private readonly sleep: (ms: number, signal?: AbortSignal) => Promise<void>
  private readonly isOnline: () => boolean
  private readonly retryMs: number[]
  private readonly maxWaitMs: number
  private readonly maxBatchBytes: number

  private model: string

  constructor(private readonly options: GeminiOptions) {
    this.model = options.model
    this.fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init))
    this.now = options.now ?? (() => new Date())
    this.sleep = options.sleep ?? defaultSleep
    this.isOnline = options.isOnline ?? (() => navigator.onLine !== false)
    this.retryMs = options.retryMs ?? [2_000, 5_000, 10_000]
    this.maxWaitMs = options.maxWaitMs ?? 60_000
    this.maxBatchBytes = options.maxBatchBytes ?? MAX_BATCH_BYTES
  }

  /** The model in use: the configured one, or the one found when Google retired it. */
  get currentModel(): string {
    return this.model
  }

  /**
   * The best Flash model the key may use for `generateContent`: `gemini-flash-latest` (Google's
   * alias for its newest Flash), else the highest version of `gemini-<n>-flash`, stable before
   * preview; never Lite or a special one (image, audio, live). `undefined` when none is listed.
   */
  private async findModel(key: string, signal?: AbortSignal): Promise<string | undefined> {
    try {
      const res = await this.fetch(`${GEMINI_BASE}/models?pageSize=1000`, {
        headers: { 'x-goog-api-key': key },
        ...(signal ? { signal } : {}),
      })
      if (!res.ok) return undefined
      const { models = [] } = (await res.json()) as {
        models?: { name?: string; supportedGenerationMethods?: string[] }[]
      }
      const names = models
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => (m.name ?? '').replace(/^models\//, ''))
      return pickFlashModel(names)
    } catch (error) {
      console.error('Could not list the Gemini models', error)
      return undefined
    }
  }

  async checkReady(): Promise<void> {
    await this.key()
  }

  private async key(): Promise<string> {
    let key: string | undefined
    try {
      key = await this.options.getKey()
    } catch (error) {
      console.error(error)
      throw new GeneratorError('network', 'Could not read the Gemini key')
    }
    if (!key) throw new GeneratorError('no-key')
    return key
  }

  async generate(request: GenerateRequest, options: GenerateOptions = {}): Promise<Question[]> {
    const key = await this.key()
    const tooLarge = request.material.find((file) => file.data.size > this.maxBatchBytes)
    if (tooLarge) throw new GeneratorError('too-large', tooLarge.name)

    const labels = fileLabels(request.material)
    const batches = planBatches(request.material, request.count, this.maxBatchBytes)
    const existing = [...(request.existing ?? [])]
    const usedIds = new Set(existing.map((q) => q.id))
    const made: Question[] = []
    let n = 0
    const nextId = () => {
      let id: string
      do id = `q-${request.uploadId}-${++n}`
      while (usedIds.has(id))
      return id
    }

    for (const [index, batch] of batches.entries()) {
      const part = { part: index + 1, parts: batches.length }
      options.onProgress?.(part)
      const batchLabels = labels.slice(batch.start, batch.start + batch.files.length)
      const body = await this.requestBody({
        topicTitle: request.topicTitle,
        count: batch.count,
        files: batch.files,
        labels: batchLabels,
        existing: [...existing, ...made],
        ...(batches.length > 1 ? { part } : {}),
        ...(request.topUp ? { topUp: true } : {}),
      })
      const questions = await this.ask(key, body, options, part, (answer) => {
        const createdAt = this.now().toISOString()
        const inputs = toQuestionInputs(answer, nextId, request.uploadId, createdAt)
        const { questions, dropped } = validateQuestions(inputs, { now: this.now(), existingIds: usedIds })
        if (dropped.length > 0) console.warn('Gemini questions dropped', dropped)
        return questions
      })
      // Questions that repeat one there is already, or one made just before, are dropped (D-28).
      const { kept, dropped } = dropDuplicates(questions.slice(0, batch.count), [...existing, ...made])
      if (dropped.length > 0) console.warn('Gemini repeated questions, dropped', dropped)
      for (const question of kept) {
        usedIds.add(question.id)
        made.push(question)
      }
    }
    if (made.length === 0) throw new GeneratorError('invalid-response', 'No valid question')
    return made
  }

  private async requestBody(input: {
    topicTitle: string
    count: number
    files: MaterialInput[]
    labels: string[]
    existing: Question[]
    part?: { part: number; parts: number }
    topUp?: boolean
  }) {
    const parts: unknown[] = [{ text: buildPrompt(input) }]
    for (const [i, file] of input.files.entries()) {
      parts.push({ text: `${input.labels[i]}:` })
      parts.push({ inlineData: { mimeType: file.mimeType, data: await toBase64(file.data) } })
    }
    return JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        temperature: 0.7,
      },
    })
  }

  /**
   * Sends one request, tries again where that may help, and returns what `read` makes of the
   * answer; an answer `read` finds nothing in is asked for once more.
   */
  private async ask(
    key: string,
    body: string,
    options: GenerateOptions,
    part: { part: number; parts: number },
    read: (answer: unknown) => Question[],
  ): Promise<Question[]> {
    let failures = 0
    let quotaWaits = 0
    let emptyAnswers = 0
    let lookedForModel = false
    for (;;) {
      if (!this.isOnline()) throw new GeneratorError('network', 'Offline')
      const url = `${GEMINI_BASE}/models/${encodeURIComponent(this.model)}:generateContent`
      let res: Response
      try {
        res = await this.fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body,
          ...(options.signal ? { signal: options.signal } : {}),
        })
      } catch (error) {
        if (options.signal?.aborted) throw error
        console.error('Gemini could not be reached', error)
        if (failures < this.retryMs.length && this.isOnline()) {
          await this.sleep(this.retryMs[failures++]!, options.signal)
          continue
        }
        throw new GeneratorError('network', String(error))
      }

      if (res.ok) {
        const questions = read(await parseAnswer(res))
        if (questions.length > 0) return questions
        if (emptyAnswers++ < 1) continue
        throw new GeneratorError('invalid-response', 'No valid question in the answer')
      }

      const problem = (await res.json().catch(() => ({}))) as GeminiError
      const detail = `${res.status} ${problem.error?.status ?? ''} ${problem.error?.message ?? ''}`.trim()
      console.error('Gemini refused', detail)
      if (res.status === 429) {
        // A per-minute limit says how long to wait; a day's quota used up says nothing, or more.
        const waitMs = retryDelay(problem)
        if (waitMs !== undefined && quotaWaits++ < 2 && waitMs <= this.maxWaitMs) {
          options.onProgress?.({ ...part, waitSeconds: Math.ceil(waitMs / 1000) })
          await this.sleep(waitMs, options.signal)
          options.onProgress?.(part)
          continue
        }
        throw new GeneratorError('quota', detail)
      }
      if (res.status >= 500) {
        if (failures < this.retryMs.length) {
          await this.sleep(this.retryMs[failures++]!, options.signal)
          continue
        }
        throw new GeneratorError('unavailable', detail)
      }
      const reasons = (problem.error?.details ?? []).map((d) => d.reason)
      if (reasons.includes('API_KEY_INVALID') || res.status === 401 || res.status === 403) {
        throw new GeneratorError('bad-key', detail)
      }
      if (res.status === 404 && !lookedForModel) {
        // Google retires models: take the best Flash model the key can use instead.
        lookedForModel = true
        const other = await this.findModel(key, options.signal)
        if (other && other !== this.model) {
          console.warn(`Gemini model ${this.model} not found, using ${other}`)
          this.model = other
          continue
        }
      }
      if (res.status === 413 || /payload size|too large/i.test(problem.error?.message ?? '')) {
        throw new GeneratorError('too-large', detail)
      }
      throw new GeneratorError('failed', detail)
    }
  }
}

/** The JSON in a successful answer; `undefined` when there is none (blocked, cut off, not JSON). */
async function parseAnswer(res: Response): Promise<unknown> {
  const answer = (await res.json().catch(() => ({}))) as GeminiResponse
  if (answer.promptFeedback?.blockReason) {
    console.warn('Gemini blocked the request', answer.promptFeedback.blockReason)
    return undefined
  }
  const candidate = answer.candidates?.[0]
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
  try {
    return JSON.parse(text)
  } catch {
    console.warn('Gemini answered without valid JSON', candidate?.finishReason, text.slice(0, 200))
    return undefined
  }
}

/** The wait a 429 asks for (`RetryInfo`, e.g. "34s"), in milliseconds. */
function retryDelay(problem: GeminiError): number | undefined {
  const info = problem.error?.details?.find((d) => d['@type']?.endsWith('RetryInfo'))
  const match = /^(\d+(?:\.\d+)?)s$/.exec(info?.retryDelay ?? '')
  return match ? Math.ceil(Number(match[1]) * 1000) : undefined
}

/** See `GeminiGenerator.findModel`. */
export function pickFlashModel(names: string[]): string | undefined {
  if (names.includes('gemini-flash-latest')) return 'gemini-flash-latest'
  const candidates = names
    .map((name) => ({ name, match: /^gemini-(\d+(?:\.\d+)?)-flash(?:-(preview[-\d]*))?$/.exec(name) }))
    .filter((c): c is { name: string; match: RegExpExecArray } => !!c.match)
    .map(({ name, match }) => ({ name, version: Number(match[1]), preview: !!match[2] }))
    .sort((a, b) => b.version - a.version || Number(a.preview) - Number(b.preview))
  return candidates[0]?.name
}
