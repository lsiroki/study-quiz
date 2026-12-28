import { useCallback, useEffect, useRef, useState } from 'react'
import { toDay } from '../../quiz/day'
import { rewardQuiz, summarize, type QuizRewards, type RewardsSummary } from '../../rewards/rewards'
import { paths, type AppFile, type Child } from '../../storage/files'
import { loadChildTopics, type ChildTopic } from '../../storage/progress'
import { readRewards, rewardTopics, writeRewards } from '../../storage/rewards'
import type { Store } from '../../storage/Store'
import { useSetHeaderStats } from '../headerStatsContext'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { HomeScreen } from './HomeScreen'
import { dailyQuiz, filesOf, planTopic, type HomePlan } from './plan'
import { ProfilePicker } from './ProfilePicker'
import { QuizScreen } from './QuizScreen'
import { QuizSession, type DailyQuizSpec, type QuizResult, type QuizSpec } from './quizSession'
import { ResultScreen } from './ResultScreen'
import { SnakeScreen } from './SnakeScreen'
import { UploadFlow, type UploadStart } from '../upload/UploadFlow'
import { runAutoTopUp } from '../../upload/topUp'
import type { UploadResult } from '../../upload/upload'

interface ResultState {
  name: 'result'
  result: QuizResult
  rewards?: QuizRewards
  next?: { quiz: DailyQuizSpec; plan: Pick<HomePlan, 'files'> }
  /** The snake game the quiz earned was played (D-26). */
  played?: boolean
}

type Screen =
  | { name: 'home' }
  | { name: 'upload'; start: UploadStart }
  | { name: 'quiz'; session: QuizSession }
  | ResultState
  /** The snake game, then back to the result it was earned on. */
  | { name: 'game'; seconds: number; back: ResultState }

type Profiles = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; children: Child[] }

/** A child's rewards summed up from their topics' history and their rewards file. */
async function loadRewards(store: Store, childId: string): Promise<RewardsSummary> {
  const [topics, file] = await Promise.all([loadChildTopics(store, childId), readRewards(store, childId)])
  return summarize(file, rewardTopics(topics), toDay(new Date()))
}

/**
 * What a finished quiz brought (its stars, new badges, the goal reached), from the topics as they
 * are after it; new badges are written to the child's rewards file.
 */
async function rewardFinishedQuiz(store: Store, childId: string, topics: ChildTopic[], result: QuizResult) {
  const file = await readRewards(store, childId)
  const now = new Date()
  const rewards = rewardQuiz(file, rewardTopics(topics), result.id, toDay(now), now)
  if (rewards.newBadges.length > 0) await writeRewards(store, childId, { ...file, ...rewards.rewards })
  return rewards
}

/**
 * The child's side of the app: profile picker, home, quiz and result. `onParent` opens the parent
 * area for the child on screen (none while no child exists yet).
 */
export function ChildApp({
  initialChildId,
  onParent,
}: {
  /** The child to show first, e.g. the one the parent area was opened for. */
  initialChildId?: string
  onParent: (childId?: string) => void
}) {
  const { store, generator, topUpPause } = useServices()
  const setHeaderStats = useSetHeaderStats()
  const [profiles, setProfiles] = useState<Profiles>({ kind: 'loading' })
  const [pickedId, setPickedId] = useState<string | null>(initialChildId ?? null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [rewards, setRewards] = useState<{ childId: string; summary: RewardsSummary } | null>(null)
  /** What the automatic top-up added for a child, shown on the home screen until put away. */
  const [news, setNews] = useState<{ childId: string; added: UploadResult[] } | null>(null)
  /** Counts up when the topics changed in the background, so the home screen loads them again. */
  const [topicsChanged, setTopicsChanged] = useState(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => void (mounted.current = false)
  }, [])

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

  const readyChildren = profiles.kind === 'ready' ? profiles.children : []
  const picked = readyChildren.find((c) => c.id === pickedId) ?? null
  const childId = picked?.id ?? (readyChildren.length === 1 ? readyChildren[0]!.id : null)

  const refreshRewards = useCallback(
    (id: string) =>
      loadRewards(store, id).then(
        (summary) => setRewards({ childId: id, summary }),
        (error: unknown) => console.error(error),
      ),
    [store],
  )

  useEffect(() => {
    if (childId) void refreshRewards(childId)
  }, [childId, refreshRewards])

  // The automatic top-up (W9): whenever the home screen shows, and when the device comes online
  // or the app back to the foreground, the topics the child needs new questions for get them, in
  // the background, one at a time. A run that ends while the child is in a quiz still counts.
  const onHome = screen.name === 'home'
  useEffect(() => {
    if (!childId || !onHome) return
    const check = () =>
      void runAutoTopUp({ store, generator, pause: topUpPause }, childId).then(
        (run) => {
          if (!mounted.current || run.added.length === 0 || run.childId !== childId) return
          setNews((old) => ({
            childId,
            added: [...(old?.childId === childId ? old.added : []), ...run.added],
          }))
          setTopicsChanged((n) => n + 1)
          void refreshRewards(childId)
        },
        (error: unknown) => console.error('Automatic top-up failed', error),
      )
    const onVisible = () => document.visibilityState === 'visible' && check()
    check()
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [childId, onHome, store, generator, topUpPause, refreshRewards])

  const summary = rewards && rewards.childId === childId ? rewards.summary : undefined
  useEffect(() => {
    setHeaderStats(summary ? { stars: summary.stars, streak: summary.streak.current } : null)
  }, [summary, setHeaderStats])
  useEffect(() => () => setHeaderStats(null), [setHeaderStats])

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
  if (!child) {
    return (
      <ProfilePicker
        children={children}
        onPick={(c) => setPickedId(c.id)}
        onParent={children.length === 0 ? () => onParent() : undefined}
      />
    )
  }

  const start = (quiz: QuizSpec, plan: Pick<HomePlan, 'files'>) => {
    setNews(null)
    setScreen({ name: 'quiz', session: new QuizSession(store, child.id, quiz, plan.files) })
  }

  async function finished(result: QuizResult) {
    const childId = child!.id
    let next: { quiz: DailyQuizSpec; plan: Pick<HomePlan, 'files'> } | undefined
    let rewards: QuizRewards | undefined
    try {
      const topics = await loadChildTopics(store, childId)
      if (result.quiz.kind === 'daily') {
        const topicId = result.quiz.topicId
        const entry = topics.find((t) => t.topic.id === topicId)
        const quiz = entry && dailyQuiz(planTopic(entry, toDay(new Date())))
        if (quiz) next = { quiz, plan: { files: filesOf(topics) } }
      }
      if (result.id) {
        rewards = await rewardFinishedQuiz(store, childId, topics, result)
        setRewards({ childId, summary: rewards.summary })
      }
    } catch (error) {
      console.error(error)
    }
    setScreen({ name: 'result', result, rewards, next })
  }

  const home = () => {
    setScreen({ name: 'home' })
    // A quiz stopped halfway may still have changed mastery.
    void refreshRewards(child.id)
  }

  switch (screen.name) {
    case 'home':
      return (
        <HomeScreen
          key={child.id}
          child={child}
          rewards={summary}
          news={news?.childId === child.id ? news.added : undefined}
          onNewsClose={() => setNews(null)}
          refresh={topicsChanged}
          onSwitch={children.length > 1 ? () => setPickedId(null) : undefined}
          onStart={start}
          onUpload={(start) => setScreen({ name: 'upload', start })}
          onParent={() => onParent(child.id)}
        />
      )
    case 'upload':
      return <UploadFlow start={screen.start} audience="child" onDone={home} onCancel={home} />
    case 'quiz':
      return <QuizScreen session={screen.session} onFinish={(result) => void finished(result)} onClose={home} />
    case 'result': {
      const { next } = screen
      return (
        <ResultScreen
          result={screen.result}
          rewards={screen.rewards}
          next={next?.quiz}
          played={screen.played}
          onNext={() => next && start(next.quiz, next.plan)}
          onPlay={(seconds) => setScreen({ name: 'game', seconds, back: screen })}
          onHome={home}
        />
      )
    }
    case 'game': {
      const { back } = screen
      return <SnakeScreen seconds={screen.seconds} onDone={() => setScreen({ ...back, played: true })} />
    }
  }
}
