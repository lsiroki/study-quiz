import { useCallback } from 'react'
import { toDay } from '../../quiz/day'
import type { Child } from '../../storage/files'
import { loadChildTopics } from '../../storage/progress'
import { readRewards } from '../../storage/rewards'
import { MasteryBar } from '../child/MasteryBar'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { childReport } from './report'
import { Status } from './Status'
import { useLoad } from './useLoad'

/** The child's results: stars, streak, the last week, each topic, the latest quizzes. */
export function OverviewTab({ child }: { child: Child }) {
  const { store } = useServices()
  const load = useCallback(async () => {
    const [topics, rewards] = await Promise.all([loadChildTopics(store, child.id), readRewards(store, child.id)])
    return childReport(topics, rewards, toDay(new Date()))
  }, [store, child.id])
  const [state] = useLoad(load)
  if (state.kind !== 'ready') return <Status state={state} />

  const { rewards, week, topics, recent } = state.value
  const t = de.parent.overview
  return (
    <div className="parent-stack">
      <section className="stat-row" aria-label={t.stars}>
        <div className="card stat">
          <span className="stat-value">⭐ {rewards.stars}</span>
          <span className="stat-label">{t.stars}</span>
        </div>
        <div className="card stat">
          <span className="stat-value">🔥 {rewards.streak.current}</span>
          <span className="stat-label">{t.streak}</span>
          <span className="stat-detail">{t.longest(rewards.streak.longest)}</span>
        </div>
        <div className="card stat">
          <span className="stat-value">{t.weekStars(week.stars)}</span>
          <span className="stat-label">{t.week}</span>
          <span className="stat-detail">{t.weekText(week.days, week.quizzes)}</span>
        </div>
      </section>

      <section aria-labelledby="overview-topics">
        <h2 id="overview-topics" className="eyebrow">
          {t.topicsTitle}
        </h2>
        {topics.length === 0 ? (
          <p className="muted">{t.noTopics}</p>
        ) : (
          <ul className="topic-list">
            {topics.map((report, i) => (
              <li key={report.topic.id} className="card report-topic">
                <div className="report-topic-head">
                  <h3 className="topic-title">{report.topic.title}</h3>
                  {i === 0 && <span className="chip chip-today">{t.today}</span>}
                </div>
                <MasteryBar mastery={report.mastery} topic={report.topic.title} />
                <p className="muted small">
                  {t.counts(report.mastery.mastered, report.mastery.learning, report.mastery.fresh)}
                </p>
                <p className="muted small">
                  {report.lastPlayed ? t.played(report.quizzes, de.parent.date(report.lastPlayed)) : t.notPlayed}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="overview-recent">
        <h2 id="overview-recent" className="section-title">
          {t.recentTitle}
        </h2>
        {recent.length === 0 ? (
          <p className="muted">{t.recentNone}</p>
        ) : (
          <ul className="recent">
            {recent.map((quiz) => (
              <li key={quiz.id} className="recent-item">
                <span className="recent-day">{de.parent.date(quiz.day)}</span>
                <span className="recent-topic">
                  {quiz.kind === 'mixed' ? `${t.mixed} (${quiz.titles.join(', ')})` : quiz.titles.join(', ')}
                </span>
                <span className="recent-score">{t.score(quiz.correct, quiz.asked)}</span>
                <span className="recent-stars" title={t.quizStarsLabel(quiz.stars)}>
                  <span aria-hidden="true">{t.quizStars(quiz.stars)}</span>
                  <span className="sr-only">{t.quizStarsLabel(quiz.stars)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
