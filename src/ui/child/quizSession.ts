import { isCorrect } from '../../quiz/grade'
import { recordAnswer } from '../../quiz/leitner'
import type { Answer } from '../../quiz/model'
import type { QuizItem } from '../../quiz/pick'
import { toDay } from '../../quiz/day'
import type { QuizKind, QuizScore } from '../../quiz/rounds'
import { starsForScore } from '../../rewards/stars'
import type { ProgressFile } from '../../storage/files'
import { writeProgress } from '../../storage/progress'
import type { Store } from '../../storage/Store'

/** A quiz to play: a round of one topic's daily quiz, or a mixed review. */
export type QuizSpec = DailyQuizSpec | MixedQuizSpec

export interface DailyQuizSpec {
  kind: Extract<QuizKind, 'daily'>
  topicId: string
  title: string
  /** "Runde 2 von 3". */
  round: number
  of: number
  items: QuizItem[]
}

export interface MixedQuizSpec {
  kind: Extract<QuizKind, 'mixed'>
  items: QuizItem[]
}

export interface QuizResult extends QuizScore {
  /** The id of the quiz's history entries; empty when nothing was answered. */
  id: string
  quiz: QuizSpec
  /** The stars the quiz earned. */
  stars: number
  /** The questions answered wrong, in the order they were asked. */
  missed: QuizItem[]
  /** Whether a write to the store failed along the way. */
  saveFailed: boolean
}

/**
 * One quiz being played: grades each answer, moves the question's Leitner card and writes the
 * topic's progress file at once (so answers are kept when the child stops halfway); when the quiz
 * is finished, adds it to the history of every topic it asked from, which is what counts a round.
 */
export class QuizSession {
  private readonly files: Map<string, ProgressFile>
  private readonly answered: { item: QuizItem; correct: boolean }[] = []
  private writes: Promise<void> = Promise.resolve()
  private failed = false

  constructor(
    private readonly store: Store,
    private readonly childId: string,
    readonly quiz: QuizSpec,
    /** The child's progress file of every topic the quiz asks from, by topic id. */
    files: ReadonlyMap<string, ProgressFile>,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.files = new Map(files)
  }

  /** Grades an answer, records it and starts saving it; returns whether it was right. */
  answer(item: QuizItem, answer: Answer): boolean {
    const correct = isCorrect(item.question, answer)
    const now = this.now()
    const file = this.file(item.topicId)
    const next = { ...file, ...recordAnswer(file, item.question.id, correct, toDay(now), now) }
    this.files.set(item.topicId, next)
    this.answered.push({ item, correct })
    this.save(item.topicId, next)
    return correct
  }

  /** Records the finished quiz in each topic's history and waits until everything is saved. */
  async finish(): Promise<QuizResult> {
    const now = this.now()
    const id = `quiz-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    const asked = this.answered.length
    const correct = this.answered.filter((a) => a.correct).length
    const stars = starsForScore({ asked, correct })
    for (const topicId of new Set(this.answered.map((a) => a.item.topicId))) {
      const own = this.answered.filter((a) => a.item.topicId === topicId)
      const file = this.file(topicId)
      const record = {
        id,
        kind: this.quiz.kind,
        day: toDay(now),
        finishedAt: now.toISOString(),
        asked: own.length,
        correct: own.filter((a) => a.correct).length,
        stars,
      }
      const next = { ...file, history: [...file.history, record] }
      this.files.set(topicId, next)
      this.save(topicId, next)
    }
    await this.writes
    return {
      id: asked > 0 ? id : '',
      quiz: this.quiz,
      asked,
      correct,
      stars,
      missed: this.answered.filter((a) => !a.correct).map((a) => a.item),
      saveFailed: this.failed,
    }
  }

  private file(topicId: string): ProgressFile {
    const file = this.files.get(topicId)
    if (!file) throw new Error(`No progress file for topic ${topicId}`)
    return file
  }

  /** Writes one after the other, so a later state never gets overwritten by an earlier one. */
  private save(topicId: string, file: ProgressFile): void {
    this.writes = this.writes
      .then(() => writeProgress(this.store, topicId, this.childId, file))
      .catch((error: unknown) => {
        console.error(error)
        this.failed = true
      })
  }
}
