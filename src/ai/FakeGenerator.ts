import type { Question } from '../quiz/model'
import type { GenerateOptions, GenerateRequest, QuestionGenerator } from './QuestionGenerator'

type Template = (topic: string, n: number) => Omit<Question, 'id' | 'createdAt' | 'upload'>

/** Canned questions about the topic itself, one of every type, so every screen has data. */
const templates: Template[] = [
  (topic, n) => ({
    type: 'mc',
    prompt: `Übungsfrage ${n} zu „${topic}“: Welche Antwort ist richtig?`,
    choices: ['Die erste', 'Die zweite', 'Die dritte'],
    answer: 1,
    difficulty: 1,
    explanation: 'In der Übung ist immer die zweite Antwort richtig.',
    source: 'Übung',
  }),
  (topic, n) => ({
    type: 'tf',
    prompt: `Übungsfrage ${n} zu „${topic}“: Diese Aussage ist wahr.`,
    answer: true,
    difficulty: 1,
    explanation: 'Die Aussage stimmt, weil sie es selbst sagt.',
    source: 'Übung',
  }),
  (topic, n) => ({
    type: 'fill',
    prompt: `Übungsfrage ${n} zu „${topic}“: Ergänze das Wort „Lern…“ zu „Lernen“.`,
    accepted: ['Lernen', 'lernen'],
    difficulty: 2,
    explanation: 'Gesucht war das Wort „Lernen“.',
    source: 'Übung',
  }),
  (topic, n) => ({
    type: 'match',
    prompt: `Übungsfrage ${n} zu „${topic}“: Ordne die Zahlen ihren Wörtern zu.`,
    pairs: [
      { left: '1', right: 'eins' },
      { left: '2', right: 'zwei' },
      { left: '3', right: 'drei' },
    ],
    difficulty: 2,
    explanation: '1 ist eins, 2 ist zwei, 3 ist drei.',
    source: 'Übung',
  }),
  (topic, n) => ({
    type: 'order',
    prompt: `Übungsfrage ${n} zu „${topic}“: Bringe die Wochentage in die richtige Reihenfolge.`,
    items: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag'],
    difficulty: 3,
    explanation: 'Die Woche beginnt mit Montag, dann folgen Dienstag, Mittwoch und Donnerstag.',
    source: 'Übung',
  }),
]

/**
 * A `QuestionGenerator` without AI: deterministic German practice questions, numbered on from the
 * existing ones so a top-up never repeats a prompt. Used in demo mode, development and tests.
 */
export class FakeGenerator implements QuestionGenerator {
  private readonly now: () => Date
  private readonly delayMs: number

  constructor(options: { now?: () => Date; delayMs?: number } = {}) {
    this.now = options.now ?? (() => new Date())
    this.delayMs = options.delayMs ?? 0
  }

  async checkReady(): Promise<void> {}

  async generate(request: GenerateRequest, options: GenerateOptions = {}): Promise<Question[]> {
    options.onProgress?.({ part: 1, parts: 1 })
    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs))
    const createdAt = this.now().toISOString()
    const existingPrompts = new Set((request.existing ?? []).map((q) => q.prompt))
    const questions: Question[] = []
    for (let n = (request.existing?.length ?? 0) + 1; questions.length < request.count; n++) {
      const template = templates[(n - 1) % templates.length]!
      const question = {
        ...template(request.topicTitle, n),
        id: `q-${request.uploadId}-${n}`,
        upload: request.uploadId,
        createdAt,
      } as Question
      if (!existingPrompts.has(question.prompt)) questions.push(question)
    }
    return questions
  }
}
