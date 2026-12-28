import type { Question } from '../quiz/model'
import type { MaterialInput } from '../storage/Store'

/**
 * Makes questions from study material. `GeminiGenerator` asks Gemini, `FakeGenerator` returns
 * canned German questions for development, tests and demos.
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
  /**
   * A top-up (W9): the material is the topic's whole material, which `existing` already asks
   * about, so the new questions are to ask what the existing ones leave out, or ask it another way.
   */
  topUp?: boolean
}

/**
 * How generating is getting on: a large upload is sent in parts (`part` of `parts`, counted from
 * 1); `waitSeconds` is set while Gemini asked to wait before the next try (a rate limit).
 */
export interface GenerateProgress {
  part: number
  parts: number
  waitSeconds?: number
}

export interface GenerateOptions {
  onProgress?: (progress: GenerateProgress) => void
  signal?: AbortSignal
}

export interface QuestionGenerator {
  /** Fails with a `GeneratorError` when generating cannot work at all (no key), before anything is saved. */
  checkReady(): Promise<void>
  /** Validated questions, each with a unique id and `upload` set to the request's upload. */
  generate(request: GenerateRequest, options?: GenerateOptions): Promise<Question[]>
}

/** Why generating failed, so the UI can show a friendly German message for each. */
export type GeneratorErrorCode =
  /** No Gemini key in the child's folder. */
  | 'no-key'
  /** Gemini refused the key. */
  | 'bad-key'
  /** The free quota is used up for now (HTTP 429). */
  | 'quota'
  /** No network, or Gemini could not be reached. */
  | 'network'
  /** Gemini is overloaded or failed on its side (HTTP 5xx). */
  | 'unavailable'
  /** A top-up found no material saved for the topic to make questions from. */
  | 'no-material'
  /** A file is too large to send. */
  | 'too-large'
  /** Gemini answered, but with nothing usable (not JSON, no valid question, blocked). */
  | 'invalid-response'
  /** Anything else. */
  | 'failed'

export class GeneratorError extends Error {
  readonly code: GeneratorErrorCode

  constructor(code: GeneratorErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'GeneratorError'
    this.code = code
  }
}
