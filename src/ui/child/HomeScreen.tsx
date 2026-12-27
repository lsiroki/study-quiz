import { useEffect, useState } from 'react'
import { paths, type AppFile, type Child, type QuestionsFile } from '../../storage/files'
import type { Topic } from '../../storage/Store'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'

interface HomeData {
  children: Child[]
  topics: Topic[]
  todayQuestionCount: number
}

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; data: HomeData }

/**
 * The child's home screen, still empty: "Heute" (the newest topic) with the quiz button, which
 * W4 brings to life together with the profile picker and the topic list.
 */
export function HomeScreen() {
  const { store } = useServices()
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    async function load(): Promise<HomeData> {
      const [app, topics] = await Promise.all([store.readJson<AppFile>(paths.app), store.listTopics()])
      const today = topics[0]
      const questions = today ? await store.readJson<QuestionsFile>(paths.questions(today.id)) : undefined
      return {
        children: app?.children ?? [],
        topics,
        todayQuestionCount: questions?.questions.length ?? 0,
      }
    }
    load().then(
      (data) => !cancelled && setState({ kind: 'ready', data }),
      (error: unknown) => {
        console.error(error)
        if (!cancelled) setState({ kind: 'failed' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [store])

  if (state.kind === 'loading') return <p className="muted">{de.status.loading}</p>
  if (state.kind === 'failed') return <p className="error">{de.status.loadFailed}</p>

  const { children, topics, todayQuestionCount } = state.data
  const today = topics[0]
  return (
    <div className="home">
      <section className="welcome">
        <h1>{de.home.greeting}</h1>
        <p>{de.home.intro}</p>
      </section>

      <section className="card today" aria-labelledby="today-label">
        <p id="today-label" className="eyebrow">
          {de.home.todayLabel}
        </p>
        {today ? (
          <>
            <h2 className="today-title">{today.title}</h2>
            <p className="muted">{de.home.questionCount(todayQuestionCount)}</p>
            <button type="button" className="button button-primary" disabled aria-describedby="start-hint">
              {de.home.startQuiz}
            </button>
            <p id="start-hint" className="hint">
              {de.home.comingSoon}
            </p>
          </>
        ) : (
          <p>{de.home.noTopic}</p>
        )}
      </section>

      {topics.length > 1 && <p className="muted center">{de.home.moreTopics(topics.length - 1)}</p>}

      {children.length > 0 && (
        <section className="children" aria-labelledby="children-label">
          <h2 id="children-label" className="eyebrow">
            {de.home.childrenLabel}
          </h2>
          <ul className="child-list">
            {children.map((child) => (
              <li key={child.id} className="child">
                <span className="child-avatar" aria-hidden="true">
                  {child.avatar}
                </span>
                <span>{child.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
