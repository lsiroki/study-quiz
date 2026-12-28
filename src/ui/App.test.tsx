import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Question } from '../quiz/model'
import { sampleTopics } from '../sample/sampleData'
import { createDemoServices } from '../services'
import { paths, type ProgressFile, type RewardsFile } from '../storage/files'
import { App } from './App'
import { de } from './i18n/de'

const questions = sampleTopics.flatMap((t) => t.questions)

/** Answers the question on screen through the UI, right or wrong. */
function answer(right: boolean) {
  const prompt = screen.getByRole('heading', { level: 1 }).textContent
  const q: Question = questions.find((candidate) => candidate.prompt === prompt)!
  const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const pool = () => within(screen.getByRole('group', { name: de.quiz.pool }))
  switch (q.type) {
    case 'mc':
      return tap(q.choices[right ? q.answer : (q.answer + 1) % q.choices.length]!)
    case 'tf':
      return tap(q.answer === right ? de.quiz.statementTrue : de.quiz.statementFalse)
    case 'fill':
      fireEvent.change(screen.getByLabelText(de.quiz.fillLabel), { target: { value: right ? q.accepted[0] : 'xyz' } })
      return tap(de.quiz.check)
    case 'match':
    case 'order': {
      const tiles = q.type === 'match' ? q.pairs.map((p) => p.right) : [...q.items]
      if (!right) tiles.reverse()
      for (const tile of tiles) fireEvent.click(pool().getByRole('button', { name: tile }))
      return tap(de.quiz.check)
    }
  }
}

/** Plays the quiz on screen to its end, answering the questions whose index `wrong` names wrong. */
async function play(count: number, wrong: number[] = []) {
  for (let i = 0; i < count; i++) {
    expect(screen.getByText(de.quiz.progress(i + 1, count))).toBeInTheDocument()
    answer(!wrong.includes(i))
    expect(await screen.findByText(wrong.includes(i) ? de.quiz.wrong : de.quiz.right)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: i === count - 1 ? de.quiz.toResult : de.quiz.next }))
  }
}

async function startAs(name: 'Mia' | 'Ben') {
  const services = await createDemoServices()
  render(<App services={services} />)
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }))
  await screen.findByRole('heading', { name: 'Flüsse Europas' })
  return services
}
const startAsMia = () => startAs('Mia')

describe('App', () => {
  it('asks who is learning, then shows the newest topic as "Heute"', async () => {
    const services = await createDemoServices()
    render(<App services={services} />)
    expect(await screen.findByRole('heading', { name: de.profiles.title })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ben/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Mia/ }))
    expect(await screen.findByRole('heading', { name: 'Flüsse Europas' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: de.home.greeting('Mia') })).toBeInTheDocument()
    expect(screen.getByText(de.home.todayLabel)).toBeInTheDocument()
    expect(screen.getByText(de.home.round(1, 3))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: de.home.startQuiz(8) })).toBeEnabled()
    expect(screen.getByText(de.home.mixedNone)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bruchrechnen' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Die Römer' })).toBeInTheDocument()
    expect(screen.getAllByRole('progressbar', { name: /Gelernt in/ })).toHaveLength(3)
    expect(screen.getByText(de.app.demoBadge)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: de.home.switchChild }))
    fireEvent.click(await screen.findByRole('button', { name: /Ben/ }))
    expect(await screen.findByRole('heading', { name: de.home.greeting('Ben') })).toBeInTheDocument()
  })

  it('plays the day’s rounds until "Für heute geschafft", saving progress through the store', async () => {
    const { store } = await startAsMia()
    fireEvent.click(screen.getByRole('button', { name: de.home.startQuiz(8) }))
    await play(8, [0, 1])

    expect(await screen.findByText(de.result.roundDone(1))).toBeInTheDocument()
    expect(screen.getByText(de.result.score(6, 8))).toBeInTheDocument()
    expect(screen.getByText(de.result.missedTitle)).toBeInTheDocument()
    const file = await store.readJson<ProgressFile>(paths.progress('Flüsse Europas', 'mia'))
    expect(Object.keys(file!.cards)).toHaveLength(8)
    expect(file!.history).toEqual([expect.objectContaining({ kind: 'daily', asked: 8, correct: 6 })])

    // The two missed questions come back in round 2.
    fireEvent.click(screen.getByRole('button', { name: de.result.nextRound(2, 3, 2) }))
    await play(2)
    expect(await screen.findByText(de.result.roundDone(2))).toBeInTheDocument()
    expect(screen.getByText(de.result.doneToday)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: de.result.home }))
    expect(await screen.findByText(de.home.doneToday)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Quiz starten/ })).not.toBeInTheDocument()
  })

  it('offers the missed questions in "Gemischte Wiederholung"', async () => {
    await startAsMia()
    fireEvent.click(screen.getByRole('button', { name: de.home.practiseTitle('Bruchrechnen') }))
    await play(6, [2])
    fireEvent.click(await screen.findByRole('button', { name: de.result.home }))
    fireEvent.click(await screen.findByRole('button', { name: de.home.mixedStart(1) }))
    expect(screen.getByText(de.quiz.mixedTitle)).toBeInTheDocument()
    await play(1)
    expect(await screen.findByText(de.result.mixedDone)).toBeInTheDocument()
    expect(screen.getByText(de.result.score(1, 1))).toBeInTheDocument()
  })

  it('keeps the answers given when the quiz is stopped halfway', async () => {
    const { store } = await startAsMia()
    fireEvent.click(screen.getByRole('button', { name: de.home.startQuiz(8) }))
    answer(true)
    await screen.findByText(de.quiz.right)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(de.quiz.close) }))
    expect(await screen.findByText(de.home.round(1, 3))).toBeInTheDocument()
    const file = await store.readJson<ProgressFile>(paths.progress('Flüsse Europas', 'mia'))
    expect(Object.keys(file!.cards)).toHaveLength(1)
    expect(file!.history).toEqual([])
  })

  it('shows Ben’s stars, streak, goal and badges, and celebrates the goal his quiz reaches', async () => {
    const { store } = await startAs('Ben')
    expect(await screen.findByTitle(de.rewards.starsLabel(24))).toBeInTheDocument()
    expect(screen.getByTitle(de.rewards.streakLabel(6))).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Kinoabend/ })).toBeInTheDocument()
    expect(screen.getByText(de.rewards.goalProgress(24, 25))).toBeInTheDocument()
    const shelf = within(screen.getByRole('region', { name: de.rewards.shelfTitle }))
    expect(shelf.getByText(de.rewards.shelfCount(2))).toBeInTheDocument()
    expect(shelf.getByText(de.rewards.topicMastered('Die Römer'))).toBeInTheDocument()
    expect(shelf.getAllByText(de.rewards.locked)).toHaveLength(2) // 7-day streak, 100 stars

    fireEvent.click(screen.getByRole('button', { name: de.home.practiseTitle('Bruchrechnen') }))
    await play(6)
    const dialog = await screen.findByRole('dialog', { name: de.rewards.celebrationTitle })
    expect(within(dialog).getByText(de.rewards.celebrationText(25, 'Kinoabend'))).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: de.rewards.celebrationClose }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(screen.getByRole('img', { name: de.rewards.quizStars(3, 3) })).toBeInTheDocument()
    expect(screen.getByText(de.rewards.starsEarned(3))).toBeInTheDocument()
    expect(screen.getByText(de.rewards.streakDay(7))).toBeInTheDocument()
    const fresh = within(screen.getByRole('region', { name: de.rewards.newBadge }))
    expect(fresh.getByText(de.rewards.badge['streak-7'].name)).toBeInTheDocument()
    expect(screen.getByText(de.rewards.goalReachedShort, { exact: false })).toBeInTheDocument()
    expect(screen.getByTitle(de.rewards.starsLabel(27))).toBeInTheDocument()
    expect(screen.getByTitle(de.rewards.streakLabel(7))).toBeInTheDocument()

    const file = await store.readJson<RewardsFile>(paths.rewards('ben'))
    expect(file!.badges.map((b) => b.id)).toEqual(['first-perfect', 'topic-mastered:Die Römer', 'streak-7'])
  })

  it('gives Mia her first stars and the "Volltreffer" badge for a quiz without a mistake', async () => {
    await startAsMia()
    expect(await screen.findByTitle(de.rewards.starsLabel(0))).toBeInTheDocument()
    expect(screen.getByText(de.rewards.shelfCount(0))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: de.home.startQuiz(8) }))
    await play(8)
    expect(await screen.findByText(de.rewards.newBadge)).toBeInTheDocument()
    expect(screen.getByText(de.rewards.badge['first-perfect'].name)).toBeInTheDocument()
    expect(screen.getByText(de.rewards.goalProgress(3, 150))).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByTitle(de.rewards.streakLabel(1))).toBeInTheDocument()

    // A round under half right earns no star and no badge.
    fireEvent.click(screen.getByRole('button', { name: de.result.home }))
    fireEvent.click(await screen.findByRole('button', { name: de.home.practiseTitle('Bruchrechnen') }))
    await play(6, [0, 1, 2, 3])
    expect(await screen.findByText(de.rewards.noStars)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: de.rewards.quizStars(0, 3) })).toBeInTheDocument()
    expect(screen.queryByText(de.rewards.newBadge)).not.toBeInTheDocument()
    expect(screen.queryByText(de.rewards.streakDay(1))).not.toBeInTheDocument()
  })

  it('offers the snake game for the stars of a round, once, and none without stars', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    await startAsMia()
    fireEvent.click(screen.getByRole('button', { name: de.home.startQuiz(8) }))
    await play(8)
    expect(await screen.findByText(de.game.rewardText(de.game.minutes(3)))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: de.game.play(3) }))
    expect(screen.getByRole('heading', { name: de.game.title })).toBeInTheDocument()
    expect(screen.getByLabelText(de.game.timeLeft)).toHaveTextContent('3:00')
    fireEvent.click(screen.getByRole('button', { name: de.game.start }))
    fireEvent.click(screen.getByRole('button', { name: de.game.stop }))
    expect(screen.getByText(de.game.overTitle)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: de.game.done }))

    // Back on the result: played, so no second game for the same round.
    expect(await screen.findByText(de.game.played)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: de.game.play(3) })).not.toBeInTheDocument()
    expect(screen.getByText(de.result.roundDone(1))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: de.result.home }))
    fireEvent.click(await screen.findByRole('button', { name: de.home.practiseTitle('Bruchrechnen') }))
    await play(6, [0, 1, 2, 3])
    expect(await screen.findByText(de.game.noStars)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Snake spielen/ })).not.toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('says so when the device goes offline', async () => {
    const services = await createDemoServices()
    render(<App services={services} />)
    await screen.findByRole('heading', { name: de.profiles.title })
    expect(screen.queryByText(de.status.offline)).not.toBeInTheDocument()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByText(de.status.offline)).toBeInTheDocument()
    onLine.mockRestore()
  })
})
