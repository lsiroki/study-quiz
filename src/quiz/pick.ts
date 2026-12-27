import type { Day } from './day'
import { isDue, type CardState, type Progress } from './leitner'
import { DIFFICULTIES, type Question } from './model'
import { shuffle, type Random } from './random'

/**
 * Picking the questions of a quiz from one topic's bank (the daily quiz) or from every topic
 * (mixed review), for one child.
 */
export const QUIZ_LENGTH = 10

/** One topic's questions with one child's progress on it. */
export interface TopicDeck {
  topicId: string
  questions: Question[]
  progress: Progress
}

/** A question picked for a quiz, with the topic whose progress its answer goes to. */
export interface QuizItem {
  topicId: string
  question: Question
}

export interface PickOptions {
  today: Day
  /** How many questions, at most; 10 by default. */
  count?: number
  random?: Random
  /**
   * When too few questions are due (or new), fill up with ones not yet due, those due soonest
   * first, so a quiz still has `count` questions where the bank has them. On by default.
   * Answering these early does not move them up a box (see `leitner.ts`).
   */
  fillAhead?: boolean
}

interface Scheduled extends QuizItem {
  card: CardState
}

/** Most urgent first: due earliest, then the lower box; ties stay in their (shuffled) order. */
const byUrgency = (a: Scheduled, b: Scheduled) =>
  a.card.due < b.card.due ? -1 : a.card.due > b.card.due ? 1 : a.card.box - b.card.box

/** Takes one from each list in turn until all are empty. */
function interleave<T>(lists: T[][]): T[] {
  const result: T[] = []
  for (let i = 0; lists.some((list) => i < list.length); i++) {
    for (const list of lists) if (i < list.length) result.push(list[i]!)
  }
  return result
}

/** Shuffled, then interleaved by difficulty (easy, medium, hard, easy, …). */
function mixDifficulty<T extends QuizItem>(items: T[], random: Random): T[] {
  const shuffled = shuffle(items, random)
  return interleave(DIFFICULTIES.map((d) => shuffled.filter((item) => item.question.difficulty === d)))
}

/** A deck's questions split into due, new and not yet due, each in the order to pick them. */
function sortDeck(deck: TopicDeck, today: Day, random: Random) {
  const due: Scheduled[] = []
  const ahead: Scheduled[] = []
  const fresh: QuizItem[] = []
  for (const question of shuffle(deck.questions, random)) {
    const card = deck.progress.cards[question.id]
    const item = { topicId: deck.topicId, question }
    if (!card) fresh.push(item)
    else (isDue(card, today) ? due : ahead).push({ ...item, card })
  }
  return { due: due.sort(byUrgency), ahead: ahead.sort(byUrgency), fresh: mixDifficulty(fresh, random) }
}

const strip = ({ topicId, question }: QuizItem): QuizItem => ({ topicId, question })

/**
 * The daily quiz of one topic: questions due first (the most overdue and lowest box first), then
 * new ones in a mix of difficulties, then (with `fillAhead`) ones not yet due. The quiz comes
 * back in a mixed order of difficulty.
 */
export function pickDailyQuiz(deck: TopicDeck, options: PickOptions): QuizItem[] {
  const { today, count = QUIZ_LENGTH, random = Math.random, fillAhead = true } = options
  const { due, fresh, ahead } = sortDeck(deck, today, random)
  const picked = [...due, ...fresh, ...(fillAhead ? ahead : [])].slice(0, count)
  return mixDifficulty(picked.map(strip), random)
}

/**
 * "Gemischte Wiederholung": due questions from every topic, taken from the topics in turn so no
 * topic crowds out the others, the most urgent of each first; then (with `fillAhead`) questions
 * not yet due, due soonest first. Only questions the child has answered before; new ones stay
 * for their topic's daily quiz.
 */
export function pickMixedReview(decks: TopicDeck[], options: PickOptions): QuizItem[] {
  const { today, count = QUIZ_LENGTH, random = Math.random, fillAhead = true } = options
  const sorted = decks.map((deck) => sortDeck(deck, today, random))
  const due = interleave(sorted.map((deck) => deck.due))
  const ahead = shuffle(sorted.flatMap((deck) => deck.ahead), random).sort(byUrgency)
  const picked = [...due, ...(fillAhead ? ahead : [])].slice(0, count)
  return mixDifficulty(picked.map(strip), random)
}

/** How many of a deck's questions are due today (new ones not counted). */
export function dueCount(deck: TopicDeck, today: Day): number {
  return deck.questions.filter((q) => {
    const card = deck.progress.cards[q.id]
    return card !== undefined && isDue(card, today)
  }).length
}
