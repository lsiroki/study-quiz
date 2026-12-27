import type { Day } from '../quiz/day'
import type { Mastery } from '../quiz/mastery'
import type { QuizRecord } from '../quiz/rounds'
import { newBadges, type EarnedBadge } from './badges'
import { goalProgress, type GoalProgress, type RedeemedGoal, type RewardGoal } from './goal'
import { finishedQuizzes, totalStars, type FinishedQuiz, type TopicHistory } from './stars'
import { streak, type Streak } from './streak'

/** What the app keeps about a child's rewards: the badges earned and the parent's goal. */
export interface Rewards {
  badges: EarnedBadge[]
  goal?: RewardGoal
  /** The goals the parent marked redeemed, oldest first (W6). */
  redeemed?: RedeemedGoal[]
  /**
   * The quiz history of topics the parent deleted (W6), so the stars and streak they earned stay.
   * They count for stars, the streak and the goal, never for "Thema gemeistert".
   */
  deletedTopics?: DeletedTopic[]
}

export interface DeletedTopic extends TopicHistory {
  title: string
  /** ISO timestamp. */
  deletedAt: string
}

/** A topic as the rewards see it: its quiz history and the child's mastery of it. */
export interface RewardTopic {
  id: string
  title: string
  history: readonly QuizRecord[]
  mastery: Mastery
}

/** Everything the screens show about a child's rewards. */
export interface RewardsSummary {
  stars: number
  streak: Streak
  badges: EarnedBadge[]
  goal?: GoalProgress
  quizzes: FinishedQuiz[]
}

export function summarize(rewards: Rewards, topics: readonly RewardTopic[], today: Day): RewardsSummary {
  const quizzes = finishedQuizzes([
    ...(rewards.deletedTopics ?? []),
    ...topics.map(({ id, history }) => ({ topicId: id, history })),
  ])
  return {
    stars: totalStars(quizzes),
    streak: streak(
      quizzes.map((quiz) => quiz.day),
      today,
    ),
    badges: rewards.badges,
    ...(rewards.goal ? { goal: goalProgress(rewards.goal, quizzes) } : {}),
    quizzes,
  }
}

/** What a finished quiz brought the child. */
export interface QuizRewards {
  /** The stars the quiz earned. */
  stars: number
  newBadges: EarnedBadge[]
  /** The goal was reached with this quiz (it had not been before): time to celebrate. */
  goalReached: boolean
  /** The quiz was the day's first, so it added a day to the streak. */
  streakExtended: boolean
  /** The rewards to keep, with the new badges added. */
  rewards: Rewards
  /** The summary after the quiz. */
  summary: RewardsSummary
}

/**
 * The rewards of a quiz just finished, from the topics as they are after it (its history entries
 * written, `quizId` naming them): its stars, the badges it earned, and whether it reached the goal.
 */
export function rewardQuiz(
  rewards: Rewards,
  topics: readonly RewardTopic[],
  quizId: string,
  today: Day,
  now: Date,
): QuizRewards {
  const summary = summarize(rewards, topics, today)
  const quiz = summary.quizzes.find((q) => q.id === quizId)
  const before = summarize(
    rewards,
    topics.map((topic) => ({ ...topic, history: topic.history.filter((record) => record.id !== quizId) })),
    today,
  )
  const earned = newBadges(rewards.badges, { quizzes: summary.quizzes, streak: summary.streak, topics }, now)
  const kept: Rewards = { ...rewards, badges: [...rewards.badges, ...earned] }
  return {
    stars: quiz?.stars ?? 0,
    newBadges: earned,
    goalReached: Boolean(summary.goal?.reached && !before.goal?.reached),
    streakExtended: summary.streak.playedToday && !before.streak.playedToday,
    rewards: kept,
    summary: { ...summary, badges: kept.badges },
  }
}
