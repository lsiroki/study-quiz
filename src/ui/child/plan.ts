import type { Day } from '../../quiz/day'
import { topicMastery, type Mastery } from '../../quiz/mastery'
import { pickMixedReview, type QuizItem } from '../../quiz/pick'
import type { Random } from '../../quiz/random'
import { nextDailyRound, type DailyRound } from '../../quiz/rounds'
import type { ProgressFile } from '../../storage/files'
import { toDeck, type ChildTopic } from '../../storage/progress'
import type { DailyQuizSpec } from './quizSession'

/** What the child's home screen offers: each topic's next round and the mixed review. */
export interface TopicSummary {
  entry: ChildTopic
  mastery: Mastery
  round: DailyRound
}

export interface HomePlan {
  /** Newest first: the first one is "Heute". */
  topics: TopicSummary[]
  mixed: QuizItem[]
  /** The child's progress file of every topic, by topic id. */
  files: Map<string, ProgressFile>
}

export function planHome(entries: ChildTopic[], today: Day, random: Random = Math.random): HomePlan {
  const topics = entries.map((entry) => planTopic(entry, today, random))
  const mixed = pickMixedReview(entries.map(toDeck), { today, random })
  return { topics, mixed, files: filesOf(entries) }
}

export function planTopic(entry: ChildTopic, today: Day, random: Random = Math.random): TopicSummary {
  return {
    entry,
    mastery: topicMastery(entry.questions, entry.progress),
    round: nextDailyRound(toDeck(entry), entry.progress.history, { today, random }),
  }
}

export const filesOf = (entries: ChildTopic[]) =>
  new Map(entries.map((entry) => [entry.topic.id, entry.progress]))

/** The quiz for a topic's next round, or `undefined` when the day is done. */
export function dailyQuiz({ entry, round }: TopicSummary): DailyQuizSpec | undefined {
  if (round.done) return undefined
  const { id, title } = entry.topic
  return { kind: 'daily', topicId: id, title, round: round.round, of: round.of, items: round.items }
}
