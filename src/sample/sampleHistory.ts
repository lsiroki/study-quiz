import { addDays, toDay, type Day } from '../quiz/day'
import { recordAnswer } from '../quiz/leitner'
import { topicMastery } from '../quiz/mastery'
import { seededRandom } from '../quiz/random'
import { nextDailyRound } from '../quiz/rounds'
import { rewardQuiz, type Rewards } from '../rewards/rewards'
import { starsForScore } from '../rewards/stars'
import { SCHEMA_VERSION, type ProgressFile, type RewardsFile } from '../storage/files'
import type { Question } from '../quiz/model'

/**
 * A past week for one sample child, played through the real quiz engine and rewards, so demo mode
 * shows a child who has been at it for a while (stars, a streak, badges, a goal nearly reached)
 * next to one who starts fresh. Days count back from `today`, so the streak is always current.
 */
export interface SampleTopicBank {
  id: string
  title: string
  questions: Question[]
}

export interface PlayedDay {
  /** Days before today (1 = yesterday). */
  daysAgo: number
  topicId: string
  /** How many of the day's rounds to play, at most. */
  rounds: number
}

export interface SampleWeek {
  progress: Map<string, ProgressFile>
  rewards: RewardsFile
}

/**
 * Plays `days` for a child. A question is answered wrong when `wrong` names it, the first time it
 * comes up on a day (`<questionId>` on its first day, `<questionId>@<daysAgo>` on a later one),
 * which brings it back in the next round; every other answer is right.
 */
export function playSampleWeek(
  banks: readonly SampleTopicBank[],
  days: readonly PlayedDay[],
  options: { today: Day; wrong: ReadonlySet<string>; goal?: { title: string; stars: number } },
): SampleWeek {
  const { today, wrong } = options
  const random = seededRandom(7)
  const progress = new Map<string, ProgressFile>(
    banks.map((bank) => [bank.id, { version: SCHEMA_VERSION, cards: {}, history: [] }]),
  )
  const firstDay = addDays(today, -Math.max(...days.map((d) => d.daysAgo)))
  let rewards: Rewards = {
    badges: [],
    ...(options.goal ? { goal: { ...options.goal, setAt: at(firstDay, 8).toISOString() } } : {}),
  }
  let quizCount = 0

  for (const played of [...days].sort((a, b) => b.daysAgo - a.daysAgo)) {
    const day = addDays(today, -played.daysAgo)
    const bank = banks.find((b) => b.id === played.topicId)!
    for (let r = 0; r < played.rounds; r++) {
      let file = progress.get(bank.id)!
      const round = nextDailyRound({ topicId: bank.id, questions: bank.questions, progress: file }, file.history, {
        today: day,
        random,
      })
      if (round.done) break
      const finishedAt = at(day, 15 + r)
      let correct = 0
      for (const { question } of round.items) {
        const card = file.cards[question.id]
        const firstToday = !card || toDay(new Date(card.lastAnswered)) !== day
        const named = card ? wrong.has(`${question.id}@${played.daysAgo}`) : wrong.has(question.id)
        const right = !(firstToday && named)
        if (right) correct++
        file = { ...file, ...recordAnswer(file, question.id, right, day, finishedAt) }
      }
      const id = `sample-quiz-${++quizCount}`
      const asked = round.items.length
      const record = { id, kind: 'daily' as const, day, finishedAt: finishedAt.toISOString(), asked, correct }
      file = { ...file, history: [...file.history, { ...record, stars: starsForScore(record) }] }
      progress.set(bank.id, file)

      const topics = banks.map((b) => {
        const p = progress.get(b.id)!
        return { id: b.id, title: b.title, history: p.history, mastery: topicMastery(b.questions, p) }
      })
      rewards = rewardQuiz(rewards, topics, id, day, finishedAt).rewards
    }
  }
  return { progress, rewards: { version: SCHEMA_VERSION, ...rewards } }
}

/** A moment on a local day, at a full hour. */
function at(day: Day, hour: number): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  const moment = new Date(year, month - 1, date, hour)
  if (toDay(moment) !== day) throw new Error(`No such day: ${day}`)
  return moment
}
