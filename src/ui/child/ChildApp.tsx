import { useEffect, useState } from 'react'
import { toDay } from '../../quiz/day'
import { paths, type AppFile, type Child } from '../../storage/files'
import { loadChildTopics } from '../../storage/progress'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { HomeScreen } from './HomeScreen'
import { dailyQuiz, filesOf, planTopic, type HomePlan } from './plan'
import { ProfilePicker } from './ProfilePicker'
import { QuizScreen } from './QuizScreen'
import { QuizSession, type DailyQuizSpec, type QuizResult, type QuizSpec } from './quizSession'
import { ResultScreen } from './ResultScreen'

type Screen =
  | { name: 'home' }
  | { name: 'quiz'; session: QuizSession }
  | { name: 'result'; result: QuizResult; next?: { quiz: DailyQuizSpec; plan: Pick<HomePlan, 'files'> } }

type Profiles = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; children: Child[] }

/** The child's side of the app: profile picker, home, quiz and result. */
export function ChildApp() {
  const { store } = useServices()
  const [profiles, setProfiles] = useState<Profiles>({ kind: 'loading' })
  const [picked, setPicked] = useState<Child | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })

  useEffect(() => {
    let cancelled = false
    store.readJson<AppFile>(paths.app).then(
      (app) => !cancelled && setProfiles({ kind: 'ready', children: app?.children ?? [] }),
      (error: unknown) => {
        console.error(error)
        if (!cancelled) setProfiles({ kind: 'failed' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [store])

  // Each new screen starts at the top.
  useEffect(() => {
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [screen, picked])

  if (profiles.kind === 'loading') return <p className="muted">{de.status.loading}</p>
  if (profiles.kind === 'failed') return <p className="error">{de.status.loadFailed}</p>

  const { children } = profiles
  // With one child (one child per Google account), there is nothing to pick.
  const child = picked ?? (children.length === 1 ? children[0]! : null)
  if (!child) return <ProfilePicker children={children} onPick={setPicked} />

  const start = (quiz: QuizSpec, plan: Pick<HomePlan, 'files'>) =>
    setScreen({ name: 'quiz', session: new QuizSession(store, child.id, quiz, plan.files) })

  async function finished(result: QuizResult) {
    let next: { quiz: DailyQuizSpec; plan: Pick<HomePlan, 'files'> } | undefined
    if (result.quiz.kind === 'daily') {
      const topicId = result.quiz.topicId
      try {
        const topics = await loadChildTopics(store, child!.id)
        const entry = topics.find((t) => t.topic.id === topicId)
        const quiz = entry && dailyQuiz(planTopic(entry, toDay(new Date())))
        if (quiz) next = { quiz, plan: { files: filesOf(topics) } }
      } catch (error) {
        console.error(error)
      }
    }
    setScreen({ name: 'result', result, next })
  }

  const home = () => setScreen({ name: 'home' })

  switch (screen.name) {
    case 'home':
      return (
        <HomeScreen
          key={child.id}
          child={child}
          onSwitch={children.length > 1 ? () => setPicked(null) : undefined}
          onStart={start}
        />
      )
    case 'quiz':
      return <QuizScreen session={screen.session} onFinish={(result) => void finished(result)} onClose={home} />
    case 'result': {
      const { next } = screen
      return (
        <ResultScreen
          result={screen.result}
          next={next?.quiz}
          onNext={() => next && start(next.quiz, next.plan)}
          onHome={home}
        />
      )
    }
  }
}
