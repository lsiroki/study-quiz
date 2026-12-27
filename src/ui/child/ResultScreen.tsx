import { scoreRatio } from '../../quiz/rounds'
import { de } from '../i18n/de'
import type { DailyQuizSpec, QuizResult } from './quizSession'

/** After a quiz: the score, the questions that come back, and the next round if there is one. */
export function ResultScreen({
  result,
  next,
  onNext,
  onHome,
}: {
  result: QuizResult
  /** The topic's next round today, when there is one. */
  next?: DailyQuizSpec
  onNext: () => void
  onHome: () => void
}) {
  const { quiz, asked, correct, missed } = result
  const ratio = scoreRatio(result)
  return (
    <div className="result">
      <section className="card result-card">
        <p className="eyebrow">{quiz.kind === 'daily' ? quiz.title : de.quiz.mixedTitle}</p>
        <h1>{quiz.kind === 'daily' ? de.result.roundDone(quiz.round) : de.result.mixedDone}</h1>
        <p className="result-score">{de.result.score(correct, asked)}</p>
        <p className="result-praise">{de.result.praise(ratio)}</p>
      </section>

      {missed.length > 0 && (
        <section className="card">
          <h2 className="result-missed-title">{de.result.missedTitle}</h2>
          <ul className="result-missed">
            {missed.map((item) => (
              <li key={`${item.topicId}/${item.question.id}`}>{item.question.prompt}</li>
            ))}
          </ul>
        </section>
      )}

      {result.saveFailed && (
        <p className="error" role="alert">
          {de.quiz.saveFailed}
        </p>
      )}

      <div className="result-actions">
        {next ? (
          <button type="button" className="button button-primary" onClick={onNext}>
            {de.result.nextRound(next.round, next.of, next.items.length)}
          </button>
        ) : (
          quiz.kind === 'daily' && <p className="muted">{de.result.doneToday}</p>
        )}
        <button type="button" className={next ? 'button button-secondary' : 'button button-primary'} onClick={onHome}>
          {de.result.home}
        </button>
      </div>
    </div>
  )
}
