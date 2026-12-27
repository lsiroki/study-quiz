import type { Question } from '../quiz/model'
import type { MaterialInput } from '../storage/Store'

/**
 * Makes questions from study material. `GeminiGenerator` (W8) asks Gemini, `FakeGenerator`
 * returns canned German questions for development, tests and demos.
 */
export interface GenerateRequest {
  topicTitle: string
  /** The upload the new questions belong to. */
  uploadId: string
  material: MaterialInput[]
  /** Questions the topic has already, so new ones do not repeat them (top-up). */
  existing?: Question[]
  /** How many questions to make, roughly. */
  count: number
}

export interface QuestionGenerator {
  generate(request: GenerateRequest): Promise<Question[]>
}

/** Why generating failed, so the UI can show a friendly German message for each. */
export type GeneratorErrorCode = 'no-key' | 'quota' | 'network' | 'invalid-response'

export class GeneratorError extends Error {
  readonly code: GeneratorErrorCode

  constructor(code: GeneratorErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'GeneratorError'
    this.code = code
  }
}
