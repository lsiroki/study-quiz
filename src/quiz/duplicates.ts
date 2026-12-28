import { normalizeText } from './grade'
import type { Question } from './model'

/**
 * The duplicate check on generated questions (W9, D-28): Gemini is told the questions a topic has
 * already, but may still ask one of them again in other words. Before new questions are appended
 * to a bank, those that repeat a question of the bank (or one made just before them) are dropped.
 *
 * Two questions count as the same when
 * - their prompts are the same (compared like fill-in answers, `normalizeText`), or
 * - they name the same numbers (or none) and
 *   - are matching or ordering questions over the same items, or
 *   - share most of their words (`SAME_WORDS`), or
 *   - share many of their words and have the same correct answer (`SAME_ANSWER_WORDS`).
 * Different numbers make different questions ("Wie viel ist 3 + 4?" and "… 3 + 5?", "Was geschah
 * 1492?" and "… 1517?"). Words are compared by their first letters, so "Fluss" and "Flusses" are
 * one word, and small words (articles, "ist", "nicht", question words) do not count.
 */
export const SAME_WORDS = 0.75
export const SAME_ANSWER_WORDS = 0.5

/** How many letters of a word are compared: a crude stem for German endings. */
const STEM = 6

const SMALL_WORDS = new Set(
  [
    'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines',
    'und', 'oder', 'aber', 'ist', 'sind', 'war', 'waren', 'wird', 'werden', 'wurde', 'wurden',
    'hat', 'haben', 'hatte', 'kann', 'man', 'es', 'er', 'sie', 'sich', 'nicht', 'kein', 'keine',
    'in', 'im', 'an', 'am', 'auf', 'aus', 'bei', 'mit', 'von', 'vom', 'zu', 'zum', 'zur',
    'fuer', 'ueber', 'als', 'auch', 'so', 'noch', 'nur', 'dass', 'wie', 'was', 'wer', 'wo',
    'wann', 'warum', 'welche', 'welcher', 'welches', 'welchen', 'welchem', 'stimmt', 'richtig',
  ].map((w) => normalizeText(w)),
)

interface Shape {
  prompt: string
  words: Set<string>
  numbers: string
  /** Matching and ordering: their items, sorted. */
  items?: string
  /** Multiple choice and fill-in: the correct answer. */
  answer?: string
}

function shape(question: Question): Shape {
  const prompt = normalizeText(question.prompt)
  const tokens = prompt.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const numbers = tokens.filter((t) => /^\p{N}+$/u.test(t)).sort().join(' ')
  const words = new Set(tokens.filter((t) => !/^\p{N}+$/u.test(t) && !SMALL_WORDS.has(t)).map((t) => t.slice(0, STEM)))
  const base: Shape = { prompt, words, numbers }
  switch (question.type) {
    case 'mc':
      return { ...base, answer: normalizeText(question.choices[question.answer] ?? '') }
    case 'fill':
      return { ...base, answer: normalizeText(question.accepted[0] ?? '') }
    case 'match':
      return { ...base, items: question.pairs.map((p) => `${normalizeText(p.left)}=${normalizeText(p.right)}`).sort().join('|') }
    case 'order':
      return { ...base, items: question.items.map(normalizeText).sort().join('|') }
    case 'tf':
      return base
  }
}

/** The share of words two prompts have in common (Jaccard). */
function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let common = 0
  for (const word of a) if (b.has(word)) common++
  return common / (a.size + b.size - common)
}

function same(a: Shape, b: Shape, aType: Question['type'], bType: Question['type']): boolean {
  if (a.prompt === b.prompt) return true
  if (a.numbers !== b.numbers) return false
  if (a.items !== undefined && a.items === b.items) return true
  const words = overlap(a.words, b.words)
  if (words >= SAME_WORDS) return true
  return aType === bType && a.answer !== undefined && a.answer === b.answer && words >= SAME_ANSWER_WORDS
}

/** Whether two questions ask the same (see above). */
export function isDuplicate(a: Question, b: Question): boolean {
  return same(shape(a), shape(b), a.type, b.type)
}

/**
 * `made` without the questions that repeat one of `bank` or one kept before them, in their order;
 * `dropped` lists each dropped question with the one it repeats.
 */
export function dropDuplicates(
  made: Question[],
  bank: Question[],
): { kept: Question[]; dropped: { question: Question; repeats: Question }[] } {
  const known = bank.map((q) => ({ q, s: shape(q) }))
  const kept: Question[] = []
  const dropped: { question: Question; repeats: Question }[] = []
  for (const question of made) {
    const s = shape(question)
    const repeats = known.find((k) => same(s, k.s, question.type, k.q.type))
    if (repeats) {
      dropped.push({ question, repeats: repeats.q })
      continue
    }
    kept.push(question)
    known.push({ q: question, s })
  }
  return { kept, dropped }
}
