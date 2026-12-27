import { addDays, type Day } from './day'

/**
 * Leitner boxes. A question the child has never answered is "new" and has no card. A correct
 * answer moves the card one box up, a wrong one back to box 1; the box sets how many days pass
 * until the question is due again. Box 5 means mastered: it still comes back, about every 16 days.
 *
 * Answering a question before it is due (an extra quiz on the same day, a mixed review that ran
 * out of due questions) does not move it up, so repeating a quiz cannot master a topic in a day;
 * a wrong answer still sends it back to box 1.
 */
export type Box = 1 | 2 | 3 | 4 | 5

export const MASTERED_BOX: Box = 5

/** Days until a card in each box is due again. */
export const BOX_INTERVAL_DAYS: Readonly<Record<Box, number>> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 }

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
}

/** One child's Leitner cards for one topic, by question id. */
export interface Progress {
  cards: Record<string, CardState>
}

export const emptyProgress = (): Progress => ({ cards: {} })

export function isDue(card: CardState, today: Day): boolean {
  return card.due <= today
}

export function isMastered(card: CardState | undefined): boolean {
  return card?.box === MASTERED_BOX
}

/** The card after an answer (a new card when the question was new). */
export function nextCard(card: CardState | undefined, correct: boolean, today: Day, now: Date): CardState {
  const counts = {
    seen: (card?.seen ?? 0) + 1,
    correct: (card?.correct ?? 0) + (correct ? 1 : 0),
    lastAnswered: now.toISOString(),
    lastCorrect: correct,
  }
  if (!correct) return { box: 1, due: addDays(today, BOX_INTERVAL_DAYS[1]), ...counts }
  if (card && !isDue(card, today)) return { box: card.box, due: card.due, ...counts }
  const box = Math.min((card?.box ?? 1) + 1, MASTERED_BOX) as Box
  return { box, due: addDays(today, BOX_INTERVAL_DAYS[box]), ...counts }
}

/** The progress after the child answered one question; the input is left unchanged. */
export function recordAnswer(
  progress: Progress,
  questionId: string,
  correct: boolean,
  today: Day,
  now: Date,
): Progress {
  return {
    ...progress,
    cards: { ...progress.cards, [questionId]: nextCard(progress.cards[questionId], correct, today, now) },
  }
}
