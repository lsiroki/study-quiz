import { addDays, type Day } from './day'
import { emptyProgress, isDue, recordAnswer, type Progress } from './leitner'
import { topicMastery } from './mastery'
import type { Difficulty, Question } from './model'
import { pickDailyQuiz } from './pick'
import { seededRandom } from './random'
import { SCHEDULE, type Schedule } from './schedule'

/**
 * A simulated child doing a topic's daily rounds, for tuning and checking the schedule (D-19).
 * Pure and deterministic for a seed; not used by the app itself.
 */
export interface Learner {
  /** The chance of a right answer on a new question. */
  fresh: number
  /** The chance of a right answer on a question in each box, from box 1 up; the last one for higher boxes. */
  boxes: number[]
}

/** A child who gets 60% of new questions right and grows surer box by box. */
export const TYPICAL_LEARNER: Learner = { fresh: 0.6, boxes: [0.7, 0.8, 0.85, 0.9] }
/** A child who finds the topic hard. */
export const SLOW_LEARNER: Learner = { fresh: 0.45, boxes: [0.6, 0.7, 0.8, 0.85] }
/** A child who finds the topic easy. */
export const QUICK_LEARNER: Learner = { fresh: 0.75, boxes: [0.85, 0.9, 0.95, 0.95] }

const chance = (learner: Learner, box: number | undefined) =>
  box === undefined ? learner.fresh : learner.boxes[Math.min(box, learner.boxes.length) - 1]!

export interface SimulationOptions {
  /** Questions in the bank; the schedule's `questionsPerUpload` by default. */
  bankSize?: number
  days: number
  schedule?: Schedule
  learner?: Learner
  seed?: number
  /** Rounds the child does each day (by day index); the schedule's `roundsPerDay` by default. */
  roundsOn?: (dayIndex: number) => number
  start?: Day
}

export interface SimulatedDay {
  day: Day
  rounds: number
  /** Answers given that day, and how many were right, new or due. */
  answers: number
  right: number
  fresh: number
  due: number
  /** Questions per box after the day (box 1 first), and still new. */
  boxes: number[]
  unseen: number
  mastered: number
  level: number
}

export function simulateBank(bankSize: number): Question[] {
  return Array.from({ length: bankSize }, (_, i) => ({
    id: `s${i}`, type: 'tf', prompt: `Aussage ${i}`, answer: true,
    difficulty: ((i % 3) + 1) as Difficulty, explanation: '', createdAt: '2026-12-01T12:00:00Z',
  }))
}

export function simulate(options: SimulationOptions): SimulatedDay[] {
  const schedule = options.schedule ?? SCHEDULE
  const learner = options.learner ?? TYPICAL_LEARNER
  const random = seededRandom(options.seed ?? 1)
  const questions = simulateBank(options.bankSize ?? schedule.questionsPerUpload)
  const now = new Date('2026-12-28T15:00:00Z')
  let progress: Progress = emptyProgress()
  let day = options.start ?? '2026-12-28'
  const result: SimulatedDay[] = []
  for (let i = 0; i < options.days; i++, day = addDays(day, 1)) {
    const rounds = options.roundsOn?.(i) ?? schedule.roundsPerDay
    let answers = 0, right = 0, fresh = 0, due = 0
    for (let r = 0; r < rounds; r++) {
      const quiz = pickDailyQuiz({ topicId: 't', questions, progress }, { today: day, schedule, random })
      for (const { question } of quiz) {
        const card = progress.cards[question.id]
        if (!card) fresh++
        else if (isDue(card, day)) due++
        const ok = random() < chance(learner, card?.box)
        answers++
        if (ok) right++
        progress = recordAnswer(progress, question.id, ok, day, now, schedule)
      }
    }
    const boxes = schedule.intervals.map(() => 0)
    for (const q of questions) {
      const card = progress.cards[q.id]
      if (card) boxes[card.box - 1]!++
    }
    const m = topicMastery(questions, progress, schedule)
    result.push({ day, rounds, answers, right, fresh, due, boxes, unseen: m.fresh, mastered: m.mastered, level: m.level })
  }
  return result
}
