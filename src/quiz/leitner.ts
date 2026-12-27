import { addDays, type Day } from './day'
import { masteredBox, SCHEDULE, type Schedule } from './schedule'

/**
 * Leitner boxes (D-15, D-19). A question the child has never answered is "new" and has no card. A
 * correct answer moves the card one box up, a wrong one back to box 1; the box sets when the
 * question is due again (`schedule.ts`: box 1 later the same day, in the next round; boxes 2 and 3
 * the next day). The last box means mastered: it still comes back, after a week.
 *
 * Answering a question before it is due (a round beyond the day's, a mixed review) does not move
 * it up, so repeating rounds cannot master a topic in a day; a wrong answer still sends it back to
 * box 1.
 */
export type Box = number

/** One child's state for one question. */
export interface CardState {
  box: Box
  /** The day the question is due again. */
  due: Day
  /** How often the child answered it, and how often correctly. */
  seen: number
  correct: number
  /** ISO timestamp of the last answer. */
  lastAnswered: string
  lastCorrect: boolean
  /** The day the child first answered it. */
  introduced: Day
}

/** One child's Leitner cards for one topic, by question id. */
export interface Progress {
  /** The day of the child's first answer on this topic: the start of its learning week. */
  started?: Day
  cards: Record<string, CardState>
}

export const emptyProgress = (): Progress => ({ cards: {} })

export function isDue(card: CardState, today: Day): boolean {
  return card.due <= today
}

export function isMastered(card: CardState | undefined, schedule: Schedule = SCHEDULE): boolean {
  return card !== undefined && card.box >= masteredBox(schedule)
}

/** Days until a card in `box` is due again. */
const interval = (box: Box, schedule: Schedule) => schedule.intervals[box - 1] ?? 1

/** The card after an answer (a new card when the question was new). */
export function nextCard(
  card: CardState | undefined,
  correct: boolean,
  today: Day,
  now: Date,
  schedule: Schedule = SCHEDULE,
): CardState {
  const counts = {
    seen: (card?.seen ?? 0) + 1,
    correct: (card?.correct ?? 0) + (correct ? 1 : 0),
    lastAnswered: now.toISOString(),
    lastCorrect: correct,
    introduced: card?.introduced ?? today,
  }
  if (!correct) return { box: 1, due: addDays(today, interval(1, schedule)), ...counts }
  if (card && !isDue(card, today)) return { box: card.box, due: card.due, ...counts }
  const box = Math.min((card?.box ?? 1) + 1, masteredBox(schedule))
  return { box, due: addDays(today, interval(box, schedule)), ...counts }
}

/** The progress after the child answered one question; the input is left unchanged. */
export function recordAnswer(
  progress: Progress,
  questionId: string,
  correct: boolean,
  today: Day,
  now: Date,
  schedule: Schedule = SCHEDULE,
): Progress {
  return {
    ...progress,
    started: progress.started ?? today,
    cards: { ...progress.cards, [questionId]: nextCard(progress.cards[questionId], correct, today, now, schedule) },
  }
}
