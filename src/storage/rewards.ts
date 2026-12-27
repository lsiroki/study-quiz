import { topicMastery } from '../quiz/mastery'
import type { RewardTopic } from '../rewards/rewards'
import { SCHEMA_VERSION, paths, type RewardsFile } from './files'
import type { ChildTopic } from './progress'
import type { Store } from './Store'

/** A child's rewards file; an empty one when the child has none yet. */
export async function readRewards(store: Store, childId: string): Promise<RewardsFile> {
  const file = await store.readJson<Partial<RewardsFile>>(paths.rewards(childId))
  return {
    version: SCHEMA_VERSION,
    badges: file?.badges ?? [],
    ...(file?.goal ? { goal: file.goal } : {}),
    ...(file?.redeemed ? { redeemed: file.redeemed } : {}),
    ...(file?.deletedTopics ? { deletedTopics: file.deletedTopics } : {}),
  }
}

export function writeRewards(store: Store, childId: string, file: RewardsFile): Promise<void> {
  return store.writeJson(paths.rewards(childId), file)
}

/** The child's topics as the rewards see them: quiz history and mastery. */
export const rewardTopics = (entries: readonly ChildTopic[]): RewardTopic[] =>
  entries.map(({ topic, questions, progress }) => ({
    id: topic.id,
    title: topic.title,
    history: progress.history,
    mastery: topicMastery(questions, progress),
  }))
