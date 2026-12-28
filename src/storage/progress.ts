import type { Progress } from '../quiz/leitner'
import type { Question } from '../quiz/model'
import type { TopicDeck } from '../quiz/pick'
import { askedQuestions } from '../quiz/review'
import { SCHEMA_VERSION, paths, type ProgressFile, type QuestionsFile } from './files'
import type { Store, Topic } from './Store'

/** A child's progress file for a topic; a fresh one when the child has not answered anything yet. */
export async function readProgress(store: Store, topicId: string, childId: string): Promise<ProgressFile> {
  const file = await store.readJson<Partial<ProgressFile>>(paths.progress(topicId, childId))
  return {
    version: SCHEMA_VERSION,
    ...(file?.started ? { started: file.started } : {}),
    cards: file?.cards ?? {},
    history: file?.history ?? [],
  }
}

export function writeProgress(store: Store, topicId: string, childId: string, file: ProgressFile): Promise<void> {
  return store.writeJson(paths.progress(topicId, childId), file)
}

/** A topic with its questions and one child's progress file on it. */
export interface ChildTopic {
  topic: Topic
  /** The questions the child is asked: the bank without the ones the parent flagged (D-29). */
  questions: Question[]
  /** How many questions of the bank the parent flagged as wrong, left out of `questions`. */
  flagged?: number
  progress: ProgressFile
}

/** Every topic (newest first) with its questions (flagged ones left out) and the child's progress. */
export async function loadChildTopics(store: Store, childId: string): Promise<ChildTopic[]> {
  const topics = await store.listTopics()
  return Promise.all(
    topics.map(async (topic) => {
      const [bank, progress] = await Promise.all([
        store.readJson<QuestionsFile>(paths.questions(topic.id)),
        readProgress(store, topic.id, childId),
      ])
      const all = bank?.questions ?? []
      const questions = askedQuestions(all)
      const flagged = all.length - questions.length
      return { topic, questions, ...(flagged > 0 ? { flagged } : {}), progress }
    }),
  )
}

export function toDeck({ topic, questions, progress }: ChildTopic): TopicDeck {
  const { started, cards }: Progress = progress
  return { topicId: topic.id, questions, progress: { ...(started ? { started } : {}), cards } }
}
