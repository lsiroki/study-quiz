/**
 * The question model as stored in `<Topic>/questions.json`. A first draft for the skeleton and the
 * sample data; W3 (quiz engine) fixes the exact model and adds validation.
 */
export type QuestionType = 'mc' | 'tf' | 'fill' | 'match' | 'order'

export type Difficulty = 1 | 2 | 3

interface BaseQuestion {
  id: string
  type: QuestionType
  /** The question as shown to the child, in German. */
  prompt: string
  difficulty: Difficulty
  /** One line explaining the correct answer, shown after answering. */
  explanation: string
  /** Where in the material the answer is, e.g. "Seite 2". */
  source?: string
  /** The upload the question was generated from. */
  upload?: string
  createdAt: string
}

export interface MultipleChoiceQuestion extends BaseQuestion {
  type: 'mc'
  choices: string[]
  /** Index into `choices`. */
  answer: number
}

export interface TrueFalseQuestion extends BaseQuestion {
  type: 'tf'
  answer: boolean
}

export interface FillInQuestion extends BaseQuestion {
  type: 'fill'
  /** Accepted answers; compared leniently (case, umlauts, spaces, end punctuation). */
  accepted: string[]
}

export interface MatchQuestion extends BaseQuestion {
  type: 'match'
  pairs: { left: string; right: string }[]
}

export interface OrderQuestion extends BaseQuestion {
  type: 'order'
  /** The items in their correct order; shown shuffled. */
  items: string[]
}

export type Question =
  | MultipleChoiceQuestion
  | TrueFalseQuestion
  | FillInQuestion
  | MatchQuestion
  | OrderQuestion
