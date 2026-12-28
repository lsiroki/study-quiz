import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Question } from '../../quiz/model'
import {
  filterReviews,
  REVIEW_FILTERS,
  reviewCounts,
  reviewQuestions,
  type QuestionReview,
  type ReviewFilter,
} from '../../quiz/review'
import type { Child } from '../../storage/files'
import { readProgress } from '../../storage/progress'
import { deleteQuestion, flagQuestion, readQuestions } from '../../storage/questions'
import type { Topic } from '../../storage/Store'
import { classes } from '../classes'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { SaveNote } from './SaveNote'
import { Status } from './Status'
import { useLoad } from './useLoad'
import { useSave } from './useSave'

const t = de.parent.questions

/**
 * A topic's questions for the parent to check (D-29): each with its correct answer and how the
 * child answered it, filtered by result; a wrong question can be flagged (no longer asked) or
 * deleted.
 */
export function QuestionsView({ topic, child, onBack }: { topic: Topic; child: Child; onBack: () => void }) {
  const { store } = useServices()
  const load = useCallback(async () => {
    const [questions, progress] = await Promise.all([
      readQuestions(store, topic.id),
      readProgress(store, topic.id, child.id),
    ])
    return reviewQuestions(questions, progress)
  }, [store, topic.id, child.id])
  const [state, reload] = useLoad(load)
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [save, run] = useSave()
  /** The question the last action was on, whose item shows how it went. */
  const [active, setActive] = useState<{ id: string; confirmDelete: boolean } | null>(null)

  useEffect(() => {
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [])

  const act = (id: string, work: () => Promise<void>, message: string) => {
    setActive({ id, confirmDelete: false })
    void run(async () => {
      await work()
      await reload()
      return message
    })
  }

  const head = (
    <>
      <button type="button" className="button button-quiet review-back" onClick={onBack}>
        {t.back}
      </button>
      <h2 id="questions-title" className="section-title">
        {t.title(topic.title)}
      </h2>
    </>
  )

  if (state.kind !== 'ready') {
    return (
      <section className="card" aria-labelledby="questions-title">
        {head}
        <Status state={state} />
      </section>
    )
  }

  const reviews = state.value
  const counts = reviewCounts(reviews)
  const shown = filterReviews(reviews, filter)
  const busy = save.kind === 'saving'
  // A note on a question no longer shown (deleted, or out of the filter now) goes above the list.
  const orphanNote = active && !shown.some((r) => r.question.id === active.id)

  return (
    <section className="card" aria-labelledby="questions-title">
      {head}
      {reviews.length === 0 ? (
        <p className="muted">{t.none}</p>
      ) : (
        <>
          <p className="muted">{t.intro(child.name)}</p>
          <div className="review-filters" role="group" aria-label={t.filterLabel}>
            {REVIEW_FILTERS.filter((f) => f !== 'flagged' || counts.flagged > 0 || filter === 'flagged').map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                className={classes('review-filter', filter === f && 'review-filter-on', `review-filter-${f}`)}
                onClick={() => setFilter(f)}
              >
                {t.filterCount(t.filter[f], counts[f])}
              </button>
            ))}
          </div>
          {orphanNote && <SaveNote state={save} />}
          {shown.length === 0 ? (
            <p className="muted">{t.empty}</p>
          ) : (
            <ol className="review-list">
              {shown.map((review) => {
                const id = review.question.id
                const mine = active?.id === id
                return (
                  <ReviewItem
                    key={id}
                    review={review}
                    number={reviews.indexOf(review) + 1}
                    busy={busy}
                    confirmDelete={mine && active.confirmDelete}
                    note={mine ? <SaveNote state={save} /> : null}
                    onFlag={(flag) =>
                      act(id, () => flagQuestion(store, topic.id, id, flag ? new Date() : undefined), flag ? t.flagged : t.unflagged)
                    }
                    onAskDelete={(ask) => setActive(ask ? { id, confirmDelete: true } : null)}
                    onDelete={() => act(id, () => deleteQuestion(store, topic.id, id), t.deleted)}
                  />
                )
              })}
            </ol>
          )}
        </>
      )}
    </section>
  )
}

function ReviewItem({
  review,
  number,
  busy,
  confirmDelete,
  note,
  onFlag,
  onAskDelete,
  onDelete,
}: {
  review: QuestionReview
  number: number
  busy: boolean
  confirmDelete: boolean
  note: ReactNode
  onFlag: (flag: boolean) => void
  onAskDelete: (ask: boolean) => void
  onDelete: () => void
}) {
  const { question, card, result, mastered } = review
  const meta = [t.number(number), t.type[question.type], t.difficulty[question.difficulty], question.source].filter(Boolean)
  return (
    <li className={classes('review-item', `review-item-${result}`)}>
      <p className="review-meta">{meta.join(' · ')}</p>
      <p className="review-prompt">{question.prompt}</p>
      <ReviewAnswer question={question} />
      {question.explanation && <p className="review-explanation">{question.explanation}</p>}

      {question.flagged ? (
        <p className="review-result review-result-flagged">
          <span aria-hidden="true">🚩 </span>
          {t.flaggedNote(de.parent.date(question.flagged))}
        </p>
      ) : (
        <p className={classes('review-result', `review-result-${result}`)}>
          <span aria-hidden="true">{result === 'new' ? '○ ' : result === 'wrong' ? '✗ ' : '✓ '}</span>
          {card
            ? [
                t.result.asked(card.seen, card.correct),
                card.lastCorrect ? t.result.lastRight : t.result.lastWrong,
                ...(mastered ? [t.result.mastered] : []),
              ].join(' · ')
            : t.result.new}
        </p>
      )}

      {confirmDelete ? (
        <div className="confirm" role="group" aria-label={t.deleteConfirm}>
          <p className="confirm-title">{t.deleteConfirm}</p>
          <p className="muted small">{t.deleteHint}</p>
          <div className="actions">
            <button type="button" className="button button-danger" disabled={busy} onClick={onDelete}>
              {t.deleteYes}
            </button>
            <button type="button" className="button button-quiet" onClick={() => onAskDelete(false)}>
              {de.parent.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="actions" role="group" aria-label={t.actions(question.prompt)}>
          {question.flagged ? (
            <button type="button" className="button button-quiet" disabled={busy} onClick={() => onFlag(false)}>
              {t.unflag}
            </button>
          ) : (
            <button
              type="button"
              className="button button-quiet"
              aria-label={t.flagFor(question.prompt)}
              disabled={busy}
              onClick={() => onFlag(true)}
            >
              <span aria-hidden="true">🚩 </span>
              {t.flag}
            </button>
          )}
          <button
            type="button"
            className="button button-quiet button-quiet-danger"
            aria-label={t.deleteFor(question.prompt)}
            onClick={() => onAskDelete(true)}
          >
            {t.delete}
          </button>
        </div>
      )}
      {note}
    </li>
  )
}

/** The question's choices or items with the correct answer marked, as the parent checks it. */
function ReviewAnswer({ question }: { question: Question }) {
  switch (question.type) {
    case 'mc':
      return (
        <ul className="review-choices">
          {question.choices.map((choice, i) => (
            <li key={i} className={classes(i === question.answer && 'review-correct')}>
              {i === question.answer ? (
                <>
                  <strong>{choice}</strong>
                  <span className="sr-only"> ({t.correctMark})</span>
                  <span aria-hidden="true"> ✓</span>
                </>
              ) : (
                choice
              )}
            </li>
          ))}
        </ul>
      )
    case 'tf':
      return (
        <p className="review-answer">
          <strong>{t.statement(question.answer)}</strong>
        </p>
      )
    case 'fill': {
      const [first, ...others] = question.accepted
      return (
        <div className="review-answer">
          <p>
            {t.accepted} <strong>{first}</strong>
          </p>
          {others.length > 0 && <p className="muted small">{t.alsoAccepted(others)}</p>}
        </div>
      )
    }
    case 'match':
      return (
        <ul className="review-choices">
          {question.pairs.map((pair) => (
            <li key={pair.left}>
              {pair.left} → <strong>{pair.right}</strong>
            </li>
          ))}
        </ul>
      )
    case 'order':
      return (
        <ol className="review-choices review-order">
          {question.items.map((item) => (
            <li key={item}>
              <strong>{item}</strong>
            </li>
          ))}
        </ol>
      )
  }
}
