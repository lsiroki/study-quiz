import { addDays, type Day } from '../../quiz/day'
import { topicMastery, type Mastery } from '../../quiz/mastery'
import { summarize, type RewardsSummary } from '../../rewards/rewards'
import type { FinishedQuiz } from '../../rewards/stars'
import type { RewardsFile } from '../../storage/files'
import type { ChildTopic } from '../../storage/progress'
import { rewardTopics } from '../../storage/rewards'
import type { Topic } from '../../storage/Store'

/** What the parent area's overview shows about one child (W6). */
export interface ChildReport {
  rewards: RewardsSummary
  /** The last seven days, today included. */
  week: { days: number; quizzes: number; stars: number }
  /** In the home screen's order: "Heute" first. */
  topics: TopicReport[]
  /** The newest finished quizzes first. */
  recent: RecentQuiz[]
}

export interface TopicReport {
  topic: Topic
  questions: number
  mastery: Mastery
  /** Finished quizzes that asked from the topic. */
  quizzes: number
  lastPlayed?: Day
}

export interface RecentQuiz extends FinishedQuiz {
  /** The titles of the topics it asked from; a deleted topic's as it was. */
  titles: string[]
}

export const RECENT_QUIZZES = 8

export function childReport(entries: readonly ChildTopic[], file: RewardsFile, today: Day): ChildReport {
  const rewards = summarize(file, rewardTopics(entries), today)
  const titles = new Map<string, string>([
    ...(file.deletedTopics ?? []).map((t) => [t.topicId, t.title] as const),
    ...entries.map((e) => [e.topic.id, e.topic.title] as const),
  ])
  const weekStart = addDays(today, -6)
  const week = rewards.quizzes.filter((quiz) => quiz.day >= weekStart && quiz.day <= today)
  return {
    rewards,
    week: {
      days: new Set(week.map((quiz) => quiz.day)).size,
      quizzes: week.length,
      stars: week.reduce((sum, quiz) => sum + quiz.stars, 0),
    },
    topics: entries.map(({ topic, questions, progress }) => ({
      topic,
      questions: questions.length,
      mastery: topicMastery(questions, progress),
      quizzes: progress.history.length,
      ...(progress.history.length > 0 ? { lastPlayed: progress.history.at(-1)!.day } : {}),
    })),
    recent: rewards.quizzes
      .slice(-RECENT_QUIZZES)
      .reverse()
      .map((quiz) => ({ ...quiz, titles: quiz.topicIds.map((id) => titles.get(id) ?? id) })),
  }
}
