import type { Question } from '../quiz/model'
import { SCHEMA_VERSION, paths, type QuestionsFile } from './files'
import type { Store } from './Store'

/**
 * A topic's question bank as the parent reviews it (D-29): read it whole, flagged questions
 * included, flag a question as wrong or take the flag back, delete a question.
 */
export async function readQuestions(store: Store, topicId: string): Promise<Question[]> {
  return (await store.readJson<QuestionsFile>(paths.questions(topicId)))?.questions ?? []
}

/** Reads the bank fresh (a top-up may have added to it meanwhile), changes it and writes it back. */
async function changeBank(store: Store, topicId: string, change: (questions: Question[]) => Question[]) {
  const file = await store.readJson<QuestionsFile>(paths.questions(topicId))
  if (!file) throw new Error(`No questions for ${topicId}`)
  await store.writeJson(paths.questions(topicId), { ...file, version: SCHEMA_VERSION, questions: change(file.questions) })
}

/**
 * Marks a question as wrong (with the time, `at`) or, with `undefined`, takes the mark back. A
 * flagged question is no longer asked; the child's card on it stays, for when the mark is taken
 * back.
 */
export function flagQuestion(store: Store, topicId: string, questionId: string, at: Date | undefined): Promise<void> {
  return changeBank(store, topicId, (questions) => {
    if (!questions.some((q) => q.id === questionId)) throw new Error(`No question ${questionId} in ${topicId}`)
    return questions.map((q) => {
      if (q.id !== questionId) return q
      const next = { ...q }
      if (at) next.flagged = at.toISOString()
      else delete next.flagged
      return next
    })
  })
}

/**
 * Deletes a question from the bank for good. The children's cards on it stay in their progress
 * files, where nothing counts them any more (mastery counts only questions in the bank).
 */
export function deleteQuestion(store: Store, topicId: string, questionId: string): Promise<void> {
  return changeBank(store, topicId, (questions) => questions.filter((q) => q.id !== questionId))
}
