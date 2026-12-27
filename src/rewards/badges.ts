import type { Mastery } from '../quiz/mastery'
import type { FinishedQuiz } from './stars'
import { totalStars } from './stars'
import type { Streak } from './streak'

/**
 * Badges (D-22). Once earned, a badge is kept (in the child's rewards file) even when what earned
 * it no longer holds: a topic topped up with new questions is no longer all mastered, but its
 * badge stays.
 */
export type BadgeKind = 'first-perfect' | 'topic-mastered' | 'streak-7' | 'stars-100'

/** The badges on the shelf, in the order shown. */
export const BADGE_KINDS: readonly BadgeKind[] = ['first-perfect', 'topic-mastered', 'streak-7', 'stars-100']

export const STREAK_BADGE_DAYS = 7
export const STARS_BADGE = 100

export interface Badge {
  /** The kind, and for "topic mastered" the topic: `topic-mastered:<topicId>`. */
  id: string
  kind: BadgeKind
  topicId?: string
  /** The topic's title when the badge was earned (the topic may be renamed or deleted later). */
  topicTitle?: string
}

export interface EarnedBadge extends Badge {
  /** ISO timestamp. */
  earnedAt: string
}

export interface BadgeTopic {
  id: string
  title: string
  mastery: Mastery
}

export interface BadgeInput {
  quizzes: readonly FinishedQuiz[]
  streak: Streak
  topics: readonly BadgeTopic[]
}

/** Every badge the child's state deserves right now. */
export function deservedBadges({ quizzes, streak, topics }: BadgeInput): Badge[] {
  const badges: Badge[] = []
  if (quizzes.some((quiz) => quiz.asked > 0 && quiz.correct === quiz.asked)) {
    badges.push({ id: 'first-perfect', kind: 'first-perfect' })
  }
  for (const topic of topics) {
    const { total, mastered } = topic.mastery
    if (total > 0 && mastered === total) {
      badges.push({ id: `topic-mastered:${topic.id}`, kind: 'topic-mastered', topicId: topic.id, topicTitle: topic.title })
    }
  }
  if (streak.longest >= STREAK_BADGE_DAYS) badges.push({ id: 'streak-7', kind: 'streak-7' })
  if (totalStars(quizzes) >= STARS_BADGE) badges.push({ id: 'stars-100', kind: 'stars-100' })
  return badges
}

/** The badges deserved now that are not earned yet, stamped with `now`. */
export function newBadges(earned: readonly EarnedBadge[], input: BadgeInput, now: Date): EarnedBadge[] {
  const have = new Set(earned.map((badge) => badge.id))
  return deservedBadges(input)
    .filter((badge) => !have.has(badge.id))
    .map((badge) => ({ ...badge, earnedAt: now.toISOString() }))
}
