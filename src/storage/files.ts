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
}

export interface TopicFile {
  version: number
  title: string
  createdAt: string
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
