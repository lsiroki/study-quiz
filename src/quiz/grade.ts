import type { Answer, Question } from './model'

/** Quotes and guillemets, stripped at both ends of a typed answer. */
const QUOTES = `"'„“”‚‘’«»‹›`
/** Punctuation a child may type after the word ("Donau."), stripped at the end only. */
const END_PUNCTUATION = '.,!?;:…'

const escape = (chars: string) => chars.replace(/[\\\]^-]/g, '\\$&')
const LEADING = new RegExp(`^[\\s${escape(QUOTES)}]+`, 'u')
const TRAILING = new RegExp(`[\\s${escape(QUOTES + END_PUNCTUATION)}]+$`, 'u')

/**
 * Normalises a fill-in answer for lenient comparison: Unicode composed form, lower case, umlauts
 * and ß written as ae/oe/ue/ss, runs of spaces as one, and quotes and end punctuation dropped.
 * A leading minus or punctuation inside the answer ("1/2", "3,5") is kept, since it can matter.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .toLocaleLowerCase('de-DE')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\s+/gu, ' ')
    .replace(LEADING, '')
    .replace(TRAILING, '')
}

/** Whether two texts are the same answer under `normalizeText`. */
export function sameText(a: string, b: string): boolean {
  return normalizeText(a) === normalizeText(b)
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

const sameSequence = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, i) => item === b[i])

/**
 * Whether an answer is correct. An answer of the wrong shape for the question's type (a string
 * for a multiple-choice question, a list of the wrong length) counts as wrong.
 */
export function isCorrect(question: Question, answer: Answer): boolean {
  switch (question.type) {
    case 'mc':
      return typeof answer === 'number' && answer === question.answer
    case 'tf':
      return typeof answer === 'boolean' && answer === question.answer
    case 'fill':
      return typeof answer === 'string' && answer.trim() !== '' &&
        question.accepted.some((accepted) => sameText(accepted, answer))
    case 'match':
      return isStringArray(answer) && sameSequence(answer, question.pairs.map((pair) => pair.right))
    case 'order':
      return isStringArray(answer) && sameSequence(answer, question.items)
  }
}
