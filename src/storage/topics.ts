import { SCHEMA_VERSION, paths, type AppFile, type TopicFile } from './files'
import { readProgress } from './progress'
import { readRewards, writeRewards } from './rewards'
import type { Store, Topic } from './Store'

/**
 * Topic management for the parent area (W6): rename, delete, and which topic is "Heute".
 * "Heute" is the topic made "Heute" or created last, whichever happened later, so a topic added
 * after the parent picked one becomes "Heute" by itself, as a new upload should.
 */
export const todayRank = (topic: Pick<Topic, 'createdAt' | 'todayAt'>): string =>
  topic.todayAt && topic.todayAt > topic.createdAt ? topic.todayAt : topic.createdAt

/** A topic as listed, from its folder name and `topic.json`. */
export function toTopic(id: string, file: TopicFile): Topic {
  const { title, createdAt, todayAt, pending } = file
  return { id, title, createdAt, ...(todayAt ? { todayAt } : {}), ...(pending?.length ? { pending } : {}) }
}

/** "Heute" first, then the others newest first. */
export function sortTopics<T extends Topic>(topics: T[]): T[] {
  const [today] = [...topics].sort((a, b) => todayRank(b).localeCompare(todayRank(a)))
  const rest = topics.filter((topic) => topic !== today).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return today ? [today, ...rest] : rest
}

/** The longest topic title. */
export const TOPIC_TITLE_MAX = 60

/** A topic title as the parent enters it; `undefined` when it is empty or too long. */
export function topicTitle(title: string): string | undefined {
  const trimmed = title.trim().replace(/\s+/g, ' ')
  return trimmed && trimmed.length <= TOPIC_TITLE_MAX ? trimmed : undefined
}

async function updateTopic(store: Store, topicId: string, change: Partial<TopicFile>): Promise<void> {
  const file = await store.readJson<TopicFile>(paths.topic(topicId))
  if (!file) throw new Error(`No topic ${topicId}`)
  await store.writeJson(paths.topic(topicId), { ...file, version: SCHEMA_VERSION, ...change })
}

/** Renames a topic. Only its title changes: the folder keeps its name, which is the topic's id. */
export const renameTopic = (store: Store, topicId: string, title: string) => updateTopic(store, topicId, { title })

export const makeToday = (store: Store, topicId: string, now: Date) =>
  updateTopic(store, topicId, { todayAt: now.toISOString() })

/**
 * Deletes a topic with its questions, material and progress. Each child's quiz history on it
 * moves into that child's rewards file first, so the stars and the streak it earned stay; badges
 * stay anyway.
 */
export async function deleteTopic(store: Store, topic: Pick<Topic, 'id' | 'title'>, now: Date): Promise<void> {
  const app = await store.readJson<AppFile>(paths.app)
  for (const child of app?.children ?? []) {
    const progress = await readProgress(store, topic.id, child.id)
    if (progress.history.length === 0) continue
    const rewards = await readRewards(store, child.id)
    const deleted = { topicId: topic.id, title: topic.title, deletedAt: now.toISOString(), history: progress.history }
    await writeRewards(store, child.id, { ...rewards, deletedTopics: [...(rewards.deletedTopics ?? []), deleted] })
  }
  await store.delete(topic.id)
}
