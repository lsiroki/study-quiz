import { useEffect, useRef, useState } from 'react'
import type { Answer } from '../../quiz/model'
import { de } from '../i18n/de'
import { Feedback } from './Feedback'
import type { QuizResult, QuizSession } from './quizSession'
import { QuestionView } from './QuestionView'

interface Given {
  answer: Answer
  correct: boolean
}

/** Plays a quiz: one question at a time, feedback after each answer, then the result. */
export function QuizScreen({
  session,
  onFinish,
  onClose,
}: {
  session: QuizSession
  onFinish: (result: QuizResult) => void
  onClose: () => void
}) {
  const { quiz } = session
  const [index, setIndex] = useState(0)
  const [given, setGiven] = useState<Given | null>(null)
  const [finishing, setFinishing] = useState(false)
  const nextButton = useRef<HTMLButtonElement>(null)
  const item = quiz.items[index]!
  const last = index === quiz.items.length - 1

  useEffect(() => {
    if (!given) return
    nextButton.current?.focus({ preventScroll: true })
    nextButton.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [given])

  function answer(value: Answer) {
    if (given) return
    setGiven({ answer: value, correct: session.answer(item, value) })
  }

  async function next() {
    if (!last) {
      setGiven(null)
      setIndex(index + 1)
      return
    }
    setFinishing(true)
    onFinish(await session.finish())
  }

  const title = quiz.kind === 'daily' ? `${quiz.title} · ${de.home.round(quiz.round, quiz.of)}` : de.quiz.mixedTitle
  const done = index + (given ? 1 : 0)
  return (
    <div className="quiz">
      <div className="quiz-top">
        <button type="button" className="button button-quiet" title={de.quiz.closeTitle} onClick={onClose}>
          <span aria-hidden="true">✕ </span>
          {de.quiz.close}
        </button>
        <span className="quiz-title">{title}</span>
      </div>
      <div
        className="quiz-progress"
        role="progressbar"
        aria-label={de.quiz.progress(index + 1, quiz.items.length)}
        aria-valuemin={0}
        aria-valuemax={quiz.items.length}
        aria-valuenow={done}
      >
        <span className="quiz-progress-fill" style={{ width: `${(done / quiz.items.length) * 100}%` }} />
      </div>
      <p className="quiz-count">{de.quiz.progress(index + 1, quiz.items.length)}</p>

      <div className="card quiz-card">
        <QuestionView key={index} question={item.question} answer={given?.answer} onAnswer={answer} />
      </div>

      {given && (
        <Feedback
          question={item.question}
          answer={given.answer}
          correct={given.correct}
          last={last}
          busy={finishing}
          onNext={() => void next()}
          nextRef={nextButton}
        />
      )}
    </div>
  )
}
