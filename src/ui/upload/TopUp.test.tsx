import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FakeGenerator } from '../../ai/FakeGenerator'
import { GeneratorError, type QuestionGenerator } from '../../ai/QuestionGenerator'
import { addDays, toDay } from '../../quiz/day'
import { createDemoServices, type Services } from '../../services'
import { SCHEMA_VERSION, paths, type ProgressFile, type QuestionsFile } from '../../storage/files'
import { App } from '../App'
import { de } from '../i18n/de'

const t = de.upload

async function services(generator: QuestionGenerator = new FakeGenerator()): Promise<Services> {
  return { ...(await createDemoServices()), generator }
}

async function home(s: Services, name = 'Mia') {
  render(<App services={s} />)
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }))
  await screen.findByRole('heading', { name: de.home.greeting(name) })
}

async function openParent() {
  await screen.findByRole('region', { name: de.home.todayLabel })
  fireEvent.click(screen.getByRole('button', { name: new RegExp(de.parent.open) }))
  const typePin = () => {
    for (const digit of '2468') fireEvent.click(screen.getByRole('button', { name: digit }))
  }
  await screen.findByRole('heading', { name: de.parent.pin.setTitle })
  typePin()
  await screen.findByRole('heading', { name: de.parent.pin.repeatTitle })
  typePin()
  await screen.findByRole('tablist', { name: de.parent.tabs.label })
}

/** Mia has learned every question of the topic in a week that is over. */
async function learned(s: Services, topicId: string) {
  const today = toDay(new Date())
  const bank = (await s.store.readJson<QuestionsFile>(paths.questions(topicId)))!.questions
  const file: ProgressFile = {
    version: SCHEMA_VERSION,
    started: addDays(today, -8),
    cards: Object.fromEntries(
      bank.map((q) => [
        q.id,
        { box: 4, due: addDays(today, 5), seen: 3, correct: 3, lastAnswered: new Date().toISOString(), lastCorrect: true, introduced: addDays(today, -8) },
      ]),
    ),
    history: [],
  }
  await s.store.writeJson(paths.progress(topicId, 'mia'), file)
}

describe('top-up', () => {
  it('"Neue Fragen erzeugen" in the parent area adds 30 questions and keeps "Heute"', async () => {
    const s = await services()
    await home(s)
    await openParent()
    fireEvent.click(await screen.findByRole('tab', { name: new RegExp(de.parent.tabs.topics) }))
    expect(await screen.findByText(de.parent.topics.topUpIntro)).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: t.topUp.startFor('Die Römer') }))
    expect(await screen.findByText(t.doneText(30, 'Die Römer'))).toBeInTheDocument()
    expect(screen.getByText(t.topUp.doneHint)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: t.doneParent }))
    await waitFor(() => {
      const first = document.querySelector<HTMLElement>('.admin-item')
      expect(within(first!).getByRole('heading', { name: 'Flüsse Europas' })).toBeInTheDocument()
    })
    const bank = await s.store.readJson<QuestionsFile>(paths.questions('Die Römer'))
    expect(bank!.questions).toHaveLength(36)
  })

  it('tops up by itself on the child’s home screen once the week is over, and says so', async () => {
    const s = await services()
    await learned(s, 'Die Römer')
    await home(s)
    expect(await screen.findByText(de.home.topUpNews('Die Römer', 30))).toBeInTheDocument()
    expect((await s.store.readJson<QuestionsFile>(paths.questions('Die Römer')))!.questions).toHaveLength(36)
    fireEvent.click(screen.getByRole('button', { name: de.home.topUpNewsClose }))
    expect(screen.queryByText(de.home.topUpNews('Die Römer', 30))).not.toBeInTheDocument()
  })

  it('stays quiet when the quota is used up, and the parent area tells why it waits', async () => {
    let calls = 0
    const quota: QuestionGenerator = {
      checkReady: async () => {},
      generate: async () => {
        calls++
        throw new GeneratorError('quota')
      },
    }
    const s = await services(quota)
    await learned(s, 'Die Römer')
    await home(s)
    await waitFor(() => expect(s.topUpPause.get()).toMatchObject({ reason: 'quota' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(calls).toBe(1)

    await openParent()
    fireEvent.click(await screen.findByRole('tab', { name: new RegExp(de.parent.tabs.topics) }))
    expect(await screen.findByText(/pausiert bis .* Uhr, weil das kostenlose Gemini-Kontingent aufgebraucht war/)).toBeInTheDocument()
  })
})
