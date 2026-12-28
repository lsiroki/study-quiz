import { describe, expect, it } from 'vitest'
import { GeminiGenerator, GEMINI_BASE, pickFlashModel } from './GeminiGenerator'
import { GeneratorError, type GenerateProgress } from './QuestionGenerator'

const now = new Date('2026-12-27T10:00:00.000Z')

function geminiQuestion(n: number) {
  return { type: 'tf', prompt: `Aussage ${n} stimmt.`, answerBool: n % 2 === 0, difficulty: 1, explanation: 'Weil.', source: 'Seite 1' }
}

const answer = (questions: unknown[]) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questions }) }] } }] }), {
    status: 200,
  })

const problem = (status: number, error: object) => new Response(JSON.stringify({ error }), { status })

interface Call {
  url: string
  key: string
  body: { contents: { parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] }[]; generationConfig: Record<string, unknown> }
}

/** A Gemini that answers each request with the next response (or throws, for a lost connection). */
function fakeGemini(...responses: (Response | Error | ((call: Call) => Response))[]) {
  const calls: Call[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      key: new Headers(init?.headers).get('x-goog-api-key') ?? '',
      body: (init?.body ? JSON.parse(String(init.body)) : {}) as Call['body'],
    }
    calls.push(call)
    const next = responses.shift()
    if (!next) throw new Error('no more responses')
    if (next instanceof Error) throw next
    return typeof next === 'function' ? next(call) : next
  }
  return { fetch: fetch as typeof globalThis.fetch, calls }
}

const sleeps: number[] = []
function generator(fetch: typeof globalThis.fetch, options: { key?: string; maxBatchBytes?: number } = {}) {
  sleeps.length = 0
  return new GeminiGenerator({
    getKey: async () => ('key' in options ? options.key : 'AIza-test'),
    model: 'gemini-test',
    fetch,
    now: () => now,
    sleep: async (ms) => void sleeps.push(ms),
    isOnline: () => true,
    ...(options.maxBatchBytes ? { maxBatchBytes: options.maxBatchBytes } : {}),
  })
}

const photo = (text: string) => ({ name: '01-seite.jpg', mimeType: 'image/jpeg', data: new Blob([text]) })
const request = { topicTitle: 'Vulkane', uploadId: 'u1', material: [photo('abc')], count: 3 }

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(GeneratorError)
  return (error as GeneratorError).code
}

describe('GeminiGenerator', () => {
  it('sends the prompt, the photos inline and the schema, and returns validated questions', async () => {
    const gemini = fakeGemini(answer([geminiQuestion(1), geminiQuestion(2), { type: 'mc', prompt: 'kaputt' }]))
    const questions = await generator(gemini.fetch).generate(request)
    const [call] = gemini.calls
    expect(call!.url).toBe(`${GEMINI_BASE}/models/gemini-test:generateContent`)
    expect(call!.key).toBe('AIza-test')
    const parts = call!.body.contents[0]!.parts
    expect(parts[0]!.text).toContain('genau 3 Fragen')
    expect(parts[1]).toEqual({ text: 'Seite 1:' })
    expect(parts[2]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: btoa('abc') } })
    expect(call!.body.generationConfig).toMatchObject({ responseMimeType: 'application/json' })
    expect(questions).toEqual([
      expect.objectContaining({ id: 'q-u1-1', type: 'tf', answer: false, upload: 'u1', createdAt: now.toISOString() }),
      expect.objectContaining({ id: 'q-u1-2', type: 'tf', answer: true }),
    ])
  })

  it('fails with no-key before asking anything when no key is set', async () => {
    const gemini = fakeGemini()
    expect(await codeOf(generator(gemini.fetch, { key: undefined }).checkReady())).toBe('no-key')
    expect(await codeOf(generator(gemini.fetch, { key: undefined }).generate(request))).toBe('no-key')
    expect(gemini.calls).toHaveLength(0)
  })

  it('splits a large upload into parts, telling each the questions made before', async () => {
    const gemini = fakeGemini(answer([geminiQuestion(1), geminiQuestion(2)]), answer([geminiQuestion(1), geminiQuestion(3)]))
    const progress: GenerateProgress[] = []
    const material = [photo('aaaa'), photo('bbbb')]
    const questions = await generator(gemini.fetch, { maxBatchBytes: 5 }).generate(
      { ...request, material, count: 4 },
      { onProgress: (p) => progress.push(p) },
    )
    expect(gemini.calls).toHaveLength(2)
    expect(progress).toEqual([
      { part: 1, parts: 2 },
      { part: 2, parts: 2 },
    ])
    const second = gemini.calls[1]!.body.contents[0]!.parts
    expect(second[0]!.text).toContain('dies ist Teil 2')
    expect(second[0]!.text).toContain('- Aussage 1 stimmt.')
    expect(second[1]).toEqual({ text: 'Seite 2:' })
    // The repeated question is dropped; ids stay unique.
    expect(questions.map((q) => q.prompt)).toEqual(['Aussage 1 stimmt.', 'Aussage 2 stimmt.', 'Aussage 3 stimmt.'])
    expect(new Set(questions.map((q) => q.id)).size).toBe(3)
  })

  it('asks a top-up for new questions and drops those that repeat the bank in other words', async () => {
    const gemini = fakeGemini(
      answer([
        { ...geminiQuestion(1), prompt: 'Magma ist das flüssige Gestein tief im Inneren der Erde.' },
        { ...geminiQuestion(2), prompt: 'Ein Vulkan kann Asche ausstoßen.' },
      ]),
    )
    const existing = [
      { id: 'q-old', type: 'tf' as const, prompt: 'Magma ist flüssiges Gestein im Inneren der Erde.', answer: true, difficulty: 1 as const, explanation: '', createdAt: now.toISOString() },
    ]
    const questions = await generator(gemini.fetch).generate({ ...request, existing, topUp: true })
    expect(gemini.calls[0]!.body.contents[0]!.parts[0]!.text).toContain('Das Kind kennt diese Fragen schon gut')
    expect(questions.map((q) => q.prompt)).toEqual(['Ein Vulkan kann Asche ausstoßen.'])
  })

  it('waits as a rate limit asks and tries again', async () => {
    const limit = problem(429, {
      status: 'RESOURCE_EXHAUSTED',
      details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '21s' }],
    })
    const gemini = fakeGemini(limit, answer([geminiQuestion(1)]))
    const progress: GenerateProgress[] = []
    const questions = await generator(gemini.fetch).generate(request, { onProgress: (p) => progress.push(p) })
    expect(questions).toHaveLength(1)
    expect(sleeps).toEqual([21_000])
    expect(progress).toContainEqual({ part: 1, parts: 1, waitSeconds: 21 })
  })

  it('gives up with quota when the day’s quota is used up', async () => {
    const gemini = fakeGemini(problem(429, { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded per day' }))
    expect(await codeOf(generator(gemini.fetch).generate(request))).toBe('quota')
    expect(gemini.calls).toHaveLength(1)
  })

  it('tries again after server errors and a lost connection, then gives up', async () => {
    const ok = fakeGemini(problem(503, { status: 'UNAVAILABLE' }), new TypeError('Failed to fetch'), answer([geminiQuestion(1)]))
    expect(await generator(ok.fetch).generate(request)).toHaveLength(1)
    expect(sleeps).toEqual([2_000, 5_000])

    const down = fakeGemini(...[1, 2, 3, 4].map(() => problem(500, { status: 'INTERNAL' })))
    expect(await codeOf(generator(down.fetch).generate(request))).toBe('unavailable')
    const offline = fakeGemini(...[1, 2, 3, 4].map(() => new TypeError('Failed to fetch')))
    expect(await codeOf(generator(offline.fetch).generate(request))).toBe('network')
  })

  it('tells a refused key, a request too large and an answer without questions apart', async () => {
    const badKey = fakeGemini(
      problem(400, { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }], message: 'API key not valid.' }),
    )
    expect(await codeOf(generator(badKey.fetch).generate(request))).toBe('bad-key')
    const large = fakeGemini(problem(400, { status: 'INVALID_ARGUMENT', message: 'Request payload size exceeds the limit' }))
    expect(await codeOf(generator(large.fetch).generate(request))).toBe('too-large')
    // Not JSON, then no valid question: asked twice, then given up.
    const notJson = new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"questions": [' }] } }] }))
    const empty = fakeGemini(notJson, answer([{ type: 'mc', prompt: 'kaputt' }]))
    expect(await codeOf(generator(empty.fetch).generate(request))).toBe('invalid-response')
    expect(empty.calls).toHaveLength(2)
  })

  it('refuses a file larger than one request takes', async () => {
    const gemini = fakeGemini()
    expect(await codeOf(generator(gemini.fetch, { maxBatchBytes: 2 }).generate(request))).toBe('too-large')
  })

  it('takes another Flash model when the configured one is gone', async () => {
    const models = new Response(
      JSON.stringify({
        models: [
          { name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-flash-lite', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
    )
    const gemini = fakeGemini(problem(404, { status: 'NOT_FOUND', message: 'models/gemini-test is not found' }), models, answer([geminiQuestion(1)]))
    const g = generator(gemini.fetch)
    expect(await g.generate(request)).toHaveLength(1)
    expect(gemini.calls.map((c) => c.url)).toEqual([
      `${GEMINI_BASE}/models/gemini-test:generateContent`,
      `${GEMINI_BASE}/models?pageSize=1000`,
      `${GEMINI_BASE}/models/gemini-3.5-flash:generateContent`,
    ])
    expect(g.currentModel).toBe('gemini-3.5-flash')
  })

  it('fails with the details when no other model is there', async () => {
    const gemini = fakeGemini(problem(404, { status: 'NOT_FOUND', message: 'not found' }), new Response('{"models":[]}'))
    const error = await generator(gemini.fetch).generate(request).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'failed', message: '404 NOT_FOUND not found' })
  })
})

describe('pickFlashModel', () => {
  it('prefers the latest alias, then the newest stable Flash', () => {
    expect(pickFlashModel(['gemini-3.5-flash', 'gemini-flash-latest'])).toBe('gemini-flash-latest')
    expect(
      pickFlashModel(['gemini-3.5-flash', 'gemini-3.8-flash-preview-09-2026', 'gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-3.8-pro']),
    ).toBe('gemini-3.8-flash')
    expect(pickFlashModel(['gemini-3.8-flash-image', 'gemini-3.8-pro'])).toBeUndefined()
  })
})
