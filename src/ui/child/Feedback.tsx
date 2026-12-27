import type { Ref } from 'react'
import type { Answer, Question } from '../../quiz/model'
import { classes } from '../classes'
import { de } from '../i18n/de'

/** The correct answer, as shown after a question. */
function CorrectAnswer({ question }: { question: Question }) {
  switch (question.type) {
    case 'mc':
      return <p className="feedback-answer">{question.choices[question.answer]}</p>
    case 'tf':
      return <p className="feedback-answer">{question.answer ? de.quiz.statementIsTrue : de.quiz.statementIsFalse}</p>
    case 'fill':
      return <p className="feedback-answer">{question.accepted[0]}</p>
    case 'match':
      return (
        <ul className="feedback-list">
          {question.pairs.map((pair) => (
            <li key={pair.left}>
              {pair.left} → <strong>{pair.right}</strong>
            </li>
          ))}
        </ul>
      )
    case 'order':
      return (
        <ol className="feedback-list">
          {question.items.map((item) => (
            <li key={item}>
              <strong>{item}</strong>
            </li>
          ))}
        </ol>
      )
  }
}

interface FeedbackProps {
  question: Question
  answer: Answer
  correct: boolean
  last: boolean
  busy: boolean
  onNext: () => void
  nextRef?: Ref<HTMLButtonElement>
}

/** Right or wrong after each answer, the correct answer, the explanation, and "Weiter". */
export function Feedback({ question, answer, correct, last, busy, onNext, nextRef }: FeedbackProps) {
  return (
    <section className={classes('feedback', correct ? 'feedback-right' : 'feedback-wrong')} aria-live="polite">
      <p className="feedback-title">
        <span aria-hidden="true">{correct ? '✓ ' : '✗ '}</span>
        {correct ? de.quiz.right : de.quiz.wrong}
      </p>
      {!correct && question.type === 'fill' && typeof answer === 'string' && (
        <p className="feedback-yours">
          {de.quiz.yourAnswer} <s>{answer}</s>
        </p>
      )}
      {!correct && (
        <div>
          <p className="feedback-label">{de.quiz.correctAnswer}</p>
          <CorrectAnswer question={question} />
        </div>
      )}
      {question.explanation && <p className="feedback-explanation">{question.explanation}</p>}
      <button ref={nextRef} type="button" className="button button-primary" disabled={busy} onClick={onNext}>
        {last ? de.quiz.toResult : de.quiz.next}
      </button>
    </section>
  )
}
