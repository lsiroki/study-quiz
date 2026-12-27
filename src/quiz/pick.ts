import { daysBetween, toDay, type Day } from './day'
import { isDue, type CardState, type Progress } from './leitner'
import { DIFFICULTIES, type Question } from './model'
import { shuffle, type Random } from './random'
import { SCHEDULE, type Schedule } from './schedule'

/**
 * Picking the questions of a quiz round from one topic's bank (the daily quiz) or from every topic
 * (mixed review), for one child (D-16, D-19).
 */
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
  /** How many questions, at most; the schedule's `questionsPerRound` by default. */
  count?: number
  schedule?: Schedule
  random?: Random
  /**
   * When too few questions are due (or new), fill up with ones not yet due, those due soonest
   * first. Off by default: answering early cannot move a question up, only back (`leitner.ts`), so
   * in the simulations it slowed learning down; a round simply has fewer questions instead.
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
 * How many new questions a round of a topic's daily quiz should bring in, so that all of them come
 * in within the schedule's `introduceDays`, spread over the day's rounds. The days count from the
 * child's first quiz on the topic, or, for questions added later (a top-up), from the day they
 * were made.
 */
export function newQuota(deck: TopicDeck, today: Day, schedule: Schedule = SCHEDULE): number {
  const { progress } = deck
  const fresh = deck.questions.filter((q) => !progress.cards[q.id])
  if (fresh.length === 0) return 0
  const added = fresh.map((q) => toDay(new Date(q.createdAt))).sort()[0]!
  const begun = progress.started ?? today
  const start = begun > added ? begun : added
  const daysLeft = Math.max(1, schedule.introduceDays - Math.max(0, daysBetween(start, today)))
  const introducedToday = deck.questions.filter((q) => progress.cards[q.id]?.introduced === today).length
  const dayTarget = Math.ceil((fresh.length + introducedToday) / daysLeft)
  const perRound = Math.ceil(dayTarget / schedule.roundsPerDay)
  return Math.max(0, Math.min(fresh.length, perRound, dayTarget - introducedToday))
}

/**
 * A round of the daily quiz of one topic: the new questions its pace asks for (`newQuota`, in a
 * mix of difficulties), the rest due questions (the most overdue and lowest box first); room left
 * goes to more new ones, then (with `fillAhead`) to ones not yet due. The round comes back in a
 * mixed order of difficulty; it is empty when nothing is due or new ("Für heute geschafft").
 */
export function pickDailyQuiz(deck: TopicDeck, options: PickOptions): QuizItem[] {
  const { today, schedule = SCHEDULE, random = Math.random, fillAhead = false } = options
  const count = options.count ?? schedule.questionsPerRound
  const { due, fresh, ahead } = sortDeck(deck, today, random)
  const quota = Math.min(newQuota(deck, today, schedule), count)
  const picked: QuizItem[] = [...fresh.slice(0, quota), ...due.slice(0, count - quota)]
  picked.push(...fresh.slice(quota, quota + count - picked.length))
  if (fillAhead) picked.push(...ahead.slice(0, count - picked.length))
  return mixDifficulty(picked.map(strip), random)
}

/**
 * "Gemischte Wiederholung": due questions from every topic, taken from the topics in turn so no
 * topic crowds out the others, the most urgent of each first; then (with `fillAhead`) questions
 * not yet due, due soonest first. Only questions the child has answered before; new ones stay
 * for their topic's daily quiz.
 */
export function pickMixedReview(decks: TopicDeck[], options: PickOptions): QuizItem[] {
  const { today, schedule = SCHEDULE, random = Math.random, fillAhead = false } = options
  const count = options.count ?? schedule.questionsPerRound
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
