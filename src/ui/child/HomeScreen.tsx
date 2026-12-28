import { useEffect, useState } from 'react'
import { toDay } from '../../quiz/day'
import type { Child } from '../../storage/files'
import { loadChildTopics } from '../../storage/progress'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import type { RewardsSummary } from '../../rewards/rewards'
import { BadgeShelf } from './BadgeShelf'
import { GoalCard } from './GoalCard'
import { ParentButton } from '../parent/ParentButton'
import { MasteryBar } from './MasteryBar'
import { dailyQuiz, planHome, type HomePlan, type TopicSummary } from './plan'
import type { QuizSpec } from './quizSession'
import type { UploadStart } from '../upload/UploadFlow'
import { PendingNote } from '../upload/PendingNote'
import type { UploadResult } from '../../upload/upload'

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; plan: HomePlan }

/**
 * The child's home screen: "Heute" (the newest topic) with its next round, "Gemischte
 * Wiederholung", the other topics with their mastery bars, the reward goal and the badge shelf.
 */
export function HomeScreen({
  child,
  rewards,
  news,
  onNewsClose,
  refresh = 0,
  onSwitch,
  onStart,
  onUpload,
  onParent,
}: {
  child: Child
  /** The child's rewards, once loaded. */
  rewards?: RewardsSummary
  /** Topics the automatic top-up just gave new questions (W9). */
  news?: UploadResult[]
  onNewsClose?: () => void
  /** Changes when the topics changed in the background: they are loaded again. */
  refresh?: number
  /** Set when there is another child to switch to. */
  onSwitch?: () => void
  onStart: (quiz: QuizSpec, plan: HomePlan) => void
  /** Opens "Neues Thema", "Material hinzufügen" or the questions still missing (W8). */
  onUpload: (start: UploadStart) => void
  onParent: () => void
}) {
  const { store } = useServices()
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    loadChildTopics(store, child.id).then(
      (topics) => !cancelled && setState({ kind: 'ready', plan: planHome(topics, toDay(new Date())) }),
      (error: unknown) => {
        console.error(error)
        if (!cancelled) setState({ kind: 'failed' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [store, child.id, refresh])

  const header = (
    <section className="welcome">
      <div className="welcome-row">
        <span className="welcome-avatar" aria-hidden="true">
          {child.avatar}
        </span>
        <h1>{de.home.greeting(child.name)}</h1>
        {onSwitch && (
          <button type="button" className="button button-quiet" title={de.home.switchChildTitle} onClick={onSwitch}>
            {de.home.switchChild}
          </button>
        )}
      </div>
      <p>{de.home.intro}</p>
    </section>
  )

  if (state.kind !== 'ready') {
    return (
      <div className="home">
        {header}
        {state.kind === 'loading' ? (
          <p className="muted">{de.status.loading}</p>
        ) : (
          <p className="error">{de.status.loadFailed}</p>
        )}
        <ParentButton onClick={onParent} />
      </div>
    )
  }

  const { plan } = state
  const [today, ...older] = plan.topics
  const start = (summary: TopicSummary) => {
    const quiz = dailyQuiz(summary)
    if (quiz) onStart(quiz, plan)
  }
  return (
    <div className="home">
      {header}

      {news && news.length > 0 && (
        <section className="card topup-news" role="status" aria-live="polite">
          {news.map((item) => (
            <p key={item.topicId} className="topup-news-title">
              <span aria-hidden="true">✨ </span>
              {de.home.topUpNews(item.title, item.added)}
            </p>
          ))}
          <p className="muted small">{de.home.topUpNewsHint}</p>
          {onNewsClose && (
            <button type="button" className="button button-quiet" onClick={onNewsClose}>
              {de.home.topUpNewsClose}
            </button>
          )}
        </section>
      )}

      <section className="card today" aria-labelledby="today-label">
        <p id="today-label" className="eyebrow">
          {de.home.todayLabel}
        </p>
        {today ? (
          <>
            <h2 className="today-title">{today.entry.topic.title}</h2>
            {today.entry.questions.length > 0 && <MasteryBar mastery={today.mastery} topic={today.entry.topic.title} />}
            {today.entry.topic.pending && (
              <PendingNote
                topic={today.entry.topic}
                onStart={() => onUpload({ kind: 'pending', topicId: today.entry.topic.id, title: today.entry.topic.title })}
              />
            )}
            {today.entry.questions.length === 0 ? null : today.round.done ? (
              <div className="done-today" role="status">
                <p className="done-title">
                  <span aria-hidden="true">🎉 </span>
                  {de.home.doneToday}
                </p>
                <p className="muted">{de.home.doneTodayHint}</p>
              </div>
            ) : (
              <>
                <p className="round">{de.home.round(today.round.round, today.round.of)}</p>
                <button type="button" className="button button-primary" onClick={() => start(today)}>
                  {de.home.startQuiz(today.round.items.length)}
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <p>{de.home.noTopic}</p>
            <button type="button" className="button button-primary" onClick={() => onUpload({ kind: 'new' })}>
              <span aria-hidden="true">➕ </span>
              {de.upload.newTopic}
            </button>
          </>
        )}
      </section>

      {rewards?.goal && <GoalCard progress={rewards.goal} />}

      {plan.topics.length > 0 && (
        <section className="card mixed" aria-labelledby="mixed-label">
          <h2 id="mixed-label" className="section-title">
            {de.home.mixedTitle}
          </h2>
          <p className="muted">{de.home.mixedIntro}</p>
          {plan.mixed.length > 0 ? (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => onStart({ kind: 'mixed', items: plan.mixed }, plan)}
            >
              {de.home.mixedStart(plan.mixed.length)}
            </button>
          ) : (
            <p className="hint hint-left">{de.home.mixedNone}</p>
          )}
        </section>
      )}

      {older.length > 0 && (
        <section className="topics" aria-labelledby="topics-label">
          <h2 id="topics-label" className="eyebrow">
            {de.home.topicsTitle}
          </h2>
          <ul className="topic-list">
            {older.map((summary) => (
              <li key={summary.entry.topic.id} className="card topic">
                <div className="topic-main">
                  <h3 className="topic-title">{summary.entry.topic.title}</h3>
                  <MasteryBar mastery={summary.mastery} topic={summary.entry.topic.title} />
                  <p className="muted topic-status">
                    {summary.round.done
                      ? de.home.doneToday
                      : `${de.home.round(summary.round.round, summary.round.of)} · ${de.home.questionCount(summary.round.items.length)}`}
                  </p>
                </div>
                {!summary.round.done && (
                  <button
                    type="button"
                    className="button button-small"
                    aria-label={de.home.practiseTitle(summary.entry.topic.title)}
                    onClick={() => start(summary)}
                  >
                    {de.home.practise}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {today && (
        <section className="card upload-entry" aria-labelledby="upload-entry-title">
          <h2 id="upload-entry-title" className="section-title">
            {de.upload.homeTitle}
          </h2>
          <p className="muted">{de.upload.homeIntro}</p>
          <div className="upload-entry-actions">
            <button type="button" className="button button-secondary" onClick={() => onUpload({ kind: 'new' })}>
              <span aria-hidden="true">➕ </span>
              {de.upload.newTopic}
            </button>
            <button type="button" className="button button-secondary" onClick={() => onUpload({ kind: 'add' })}>
              <span aria-hidden="true">📷 </span>
              {de.upload.addMaterial}
            </button>
          </div>
        </section>
      )}

      {rewards && <BadgeShelf badges={rewards.badges} />}

      <ParentButton onClick={onParent} />
    </div>
  )
}
