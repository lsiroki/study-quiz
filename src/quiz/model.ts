/**
 * The question model as stored in `<Topic>/questions.json`. Every question is graded without AI
 * (D-5). Questions from outside the app (Gemini, a hand-edited file) go through `validate.ts`
 * first, which drops broken ones and cleans up the rest.
 */
export type QuestionType = 'mc' | 'tf' | 'fill' | 'match' | 'order'

export const QUESTION_TYPES: readonly QuestionType[] = ['mc', 'tf', 'fill', 'match', 'order']

/** 1 easy, 2 medium, 3 hard. */
export type Difficulty = 1 | 2 | 3

export const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3]

interface BaseQuestion {
  /** Unique within the topic. */
  id: string
  type: QuestionType
  /** The question as shown to the child, in German. */
  prompt: string
  difficulty: Difficulty
  /** One line explaining the correct answer, shown after answering; may be empty. */
  explanation: string
  /** Where in the material the answer is, e.g. "Seite 2". */
  source?: string
  /** The upload the question was generated from. */
  upload?: string
  /** ISO timestamp. */
  createdAt: string
  /**
   * ISO timestamp: when the parent marked the question as wrong in the parent area. A flagged
   * question is no longer asked and does not count for mastery or the top-up, but stays in the
   * bank, so new questions from Gemini do not repeat it (`review.ts`).
   */
  flagged?: string
}

/** Multiple choice: one correct choice among two or more, all different. */
export interface MultipleChoiceQuestion extends BaseQuestion {
  type: 'mc'
  choices: string[]
  /** Index into `choices`. */
  answer: number
}

/** True or false: the prompt is a statement. */
export interface TrueFalseQuestion extends BaseQuestion {
  type: 'tf'
  answer: boolean
}

/** Fill in a word: correct when it matches one accepted answer, compared leniently (`grade.ts`). */
export interface FillInQuestion extends BaseQuestion {
  type: 'fill'
  /** Accepted answers, at least one; the first is the one shown as the correct answer. */
  accepted: string[]
}

/** Match each left item to its right item; at least two pairs, lefts and rights each distinct. */
export interface MatchQuestion extends BaseQuestion {
  type: 'match'
  pairs: { left: string; right: string }[]
}

/** Put items in order; at least two, all distinct. */
export interface OrderQuestion extends BaseQuestion {
  type: 'order'
  /** The items in their correct order; shown scrambled. */
  items: string[]
}

export type Question =
  | MultipleChoiceQuestion
  | TrueFalseQuestion
  | FillInQuestion
  | MatchQuestion
  | OrderQuestion

/**
 * What the child answered, per question type:
 * - `mc`: the index into `choices` (the original index, whatever order the screen showed them in)
 * - `tf`: `true` or `false`
 * - `fill`: the typed text
 * - `match`: for each pair, in the order of `pairs`, the right item the child put next to its left
 * - `order`: the items in the order the child put them
 */
export type Answer = number | boolean | string | string[]
