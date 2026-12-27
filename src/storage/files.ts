import type { PinHash } from '../auth/pin'
import type { Progress } from '../quiz/leitner'
import type { Question } from '../quiz/model'
import type { QuizRecord } from '../quiz/rounds'
import type { Rewards } from '../rewards/rewards'

/**
 * The JSON files in the `Study Quiz/` folder. Every file carries a `version` so later releases
 * can migrate it. Paths are relative to the folder, with `/` as separator.
 */
export const SCHEMA_VERSION = 1

export const paths = {
  app: 'app.json',
  geminiKey: 'settings/gemini-key.json',
  topic: (topicId: string) => `${topicId}/topic.json`,
  questions: (topicId: string) => `${topicId}/questions.json`,
  progress: (topicId: string, childId: string) => `${topicId}/progress-${childId}.json`,
  rewards: (childId: string) => `rewards-${childId}.json`,
} as const

export interface Child {
  id: string
  name: string
  /** An emoji shown as the child's avatar. */
  avatar: string
  /** The child's Google account, used to preselect their profile. */
  email?: string
}

export interface AppFile {
  version: number
  children: Child[]
  /** The parent area's PIN (W6), set on its first use; missing until then. */
  pin?: PinHash
}

export interface TopicFile {
  version: number
  title: string
  createdAt: string
  /**
   * ISO timestamp: when the parent made this topic "Heute" (W6). "Heute" is the topic with the
   * latest `todayAt` or `createdAt`, so a topic added later becomes "Heute" by itself.
   */
  todayAt?: string
  /**
   * Uploads saved to `material/` whose questions are not made yet, because generating them failed
   * (no key, the quota used up, no network). They are made on the next try (W8, D-27).
   */
  pending?: string[]
}

/** `settings/gemini-key.json` (D-3). */
export interface GeminiKeyFile {
  version: number
  key: string
}

export interface QuestionsFile {
  version: number
  questions: Question[]
}

/**
 * `<Topic>/progress-<childId>.json`: one child's Leitner cards for one topic (D-6, D-18) and the
 * quizzes the child finished on it, oldest first.
 */
export interface ProgressFile extends Progress {
  version: number
  history: QuizRecord[]
}

/**
 * `rewards-<childId>.json` (D-22): the badges the child earned and the reward goal the parent set.
 * Stars and the streak are not kept here: they follow from the quiz history in the progress files.
 */
export interface RewardsFile extends Rewards {
  version: number
}
