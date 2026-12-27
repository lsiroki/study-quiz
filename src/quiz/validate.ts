import { normalizeText } from './grade'
import { DIFFICULTIES, type Difficulty, type Question } from './model'

/**
 * Validates questions from outside the app (Gemini's output, a `questions.json` edited by hand):
 * broken questions are dropped with a reason, the rest come back cleaned. Strict on what grading
 * needs (the prompt, the answer, choices that are told apart), lenient on metadata: a missing
 * difficulty becomes 2, a missing explanation an empty one, a missing `createdAt` the given time.
 * Strings are trimmed and unknown fields left out.
 */
export interface DroppedQuestion {
  /** The question's position in the input. */
  index: number
  id?: string
  reason: DropReason
}

export type DropReason =
  | 'not-an-object'
  | 'missing-id'
  | 'duplicate-id'
  | 'unknown-type'
  | 'missing-prompt'
  | 'bad-choices'
  | 'bad-answer'
  | 'bad-accepted'
  | 'bad-pairs'
  | 'bad-items'

export interface ValidationResult {
  questions: Question[]
  dropped: DroppedQuestion[]
}

export interface ValidateOptions {
  /** Used as `createdAt` where a question has none. */
  now?: Date
  /** Ids the topic has already (on a top-up): a question reusing one is dropped. */
  existingIds?: Iterable<string>
}

type Raw = Record<string, unknown>
type Checked = { question: Question } | { reason: DropReason }

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined

/** A list of non-empty strings, trimmed, or `undefined` when anything in it is not one. */
function texts(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const result = value.map(text)
  return result.every((item) => item !== undefined) ? (result as string[]) : undefined
}

const distinct = (items: string[]) => new Set(items.map(normalizeText)).size === items.length

function difficulty(value: unknown): Difficulty {
  const n = typeof value === 'string' ? Number(value) : value
  return DIFFICULTIES.includes(n as Difficulty) ? (n as Difficulty) : 2
}

function checkQuestion(raw: Raw, now: Date): Checked {
  const prompt = text(raw.prompt)
  if (!prompt) return { reason: 'missing-prompt' }
  const base = {
    id: text(raw.id)!,
    prompt,
    difficulty: difficulty(raw.difficulty),
    explanation: text(raw.explanation) ?? '',
    createdAt: text(raw.createdAt) ?? now.toISOString(),
    ...(text(raw.source) ? { source: text(raw.source) } : {}),
    ...(text(raw.upload) ? { upload: text(raw.upload) } : {}),
  }

  switch (raw.type) {
    case 'mc': {
      const choices = texts(raw.choices)
      if (!choices || choices.length < 2 || !distinct(choices)) return { reason: 'bad-choices' }
      const answer = raw.answer
      if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer >= choices.length) {
        return { reason: 'bad-answer' }
      }
      return { question: { ...base, type: 'mc', choices, answer } }
    }
    case 'tf': {
      const answer = raw.answer === 'true' ? true : raw.answer === 'false' ? false : raw.answer
      if (typeof answer !== 'boolean') return { reason: 'bad-answer' }
      return { question: { ...base, type: 'tf', answer } }
    }
    case 'fill': {
      // A single `answer` string is taken as the one accepted answer.
      const given = raw.accepted ?? (typeof raw.answer === 'string' ? [raw.answer] : undefined)
      const accepted = texts(given)
      if (!accepted) return { reason: 'bad-accepted' }
      // Keep the first of answers that compare the same, and none that is only punctuation.
      const keys = accepted.map(normalizeText)
      const unique = accepted.filter((_, i) => keys[i] !== '' && keys.indexOf(keys[i]!) === i)
      if (unique.length === 0) return { reason: 'bad-accepted' }
      return { question: { ...base, type: 'fill', accepted: unique } }
    }
    case 'match': {
      if (!Array.isArray(raw.pairs)) return { reason: 'bad-pairs' }
      const pairs = raw.pairs.map((pair: unknown) => {
        if (typeof pair !== 'object' || pair === null) return undefined
        const left = text((pair as Raw).left)
        const right = text((pair as Raw).right)
        return left && right ? { left, right } : undefined
      })
      if (pairs.length < 2 || pairs.some((pair) => !pair)) return { reason: 'bad-pairs' }
      const valid = pairs as { left: string; right: string }[]
      if (!distinct(valid.map((p) => p.left)) || !distinct(valid.map((p) => p.right))) {
        return { reason: 'bad-pairs' }
      }
      return { question: { ...base, type: 'match', pairs: valid } }
    }
    case 'order': {
      const items = texts(raw.items)
      if (!items || items.length < 2 || !distinct(items)) return { reason: 'bad-items' }
      return { question: { ...base, type: 'order', items } }
    }
    default:
      return { reason: 'unknown-type' }
  }
}

/** Validates a list of questions; anything that is not a list gives no questions. */
export function validateQuestions(input: unknown, options: ValidateOptions = {}): ValidationResult {
  const now = options.now ?? new Date()
  const seen = new Set(options.existingIds ?? [])
  const questions: Question[] = []
  const dropped: DroppedQuestion[] = []
  if (!Array.isArray(input)) return { questions, dropped }

  input.forEach((raw: unknown, index) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      dropped.push({ index, reason: 'not-an-object' })
      return
    }
    const id = text((raw as Raw).id)
    if (!id) {
      dropped.push({ index, reason: 'missing-id' })
      return
    }
    if (seen.has(id)) {
      dropped.push({ index, id, reason: 'duplicate-id' })
      return
    }
    const checked = checkQuestion(raw as Raw, now)
    if ('reason' in checked) {
      dropped.push({ index, id, reason: checked.reason })
      return
    }
    seen.add(id)
    questions.push(checked.question)
  })
  return { questions, dropped }
}
