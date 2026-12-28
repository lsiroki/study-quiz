import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { checkPin } from '../../auth/pin'
import { createDemoServices, type Services } from '../../services'
import { paths, type AppFile, type QuestionsFile, type RewardsFile } from '../../storage/files'
import { loadChildTopics } from '../../storage/progress'
import { readGeminiKey } from '../../storage/geminiKey'
import { MemoryStore } from '../../storage/MemoryStore'
import { App } from '../App'
import { de } from '../i18n/de'

const p = de.parent

function typePin(pin: string) {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}

async function home(services: Services, name: 'Mia' | 'Ben') {
  render(<App services={services} />)
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }))
  await screen.findByRole('heading', { name: de.home.greeting(name) })
}

/** Opens the parent area from the home screen, setting the PIN on first use. */
async function openParent(pin = '2468') {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(p.open) }))
  const title = await screen.findByRole('heading', { level: 1 })
  if (title.textContent === p.pin.setTitle) {
    typePin(pin)
    await screen.findByRole('heading', { name: p.pin.repeatTitle })
    typePin(pin)
  } else {
    typePin(pin)
  }
  await screen.findByRole('tablist', { name: p.tabs.label })
}

const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(name) }))
const close = () => fireEvent.click(screen.getByRole('button', { name: p.close }))

describe('parent area', () => {
  it('sets the PIN on first use, keeps only its hash, and asks for it the next time', async () => {
    const services = await createDemoServices()
    await home(services, 'Mia')
    fireEvent.click(screen.getByRole('button', { name: new RegExp(p.open) }))
    expect(await screen.findByRole('heading', { name: p.pin.setTitle })).toBeInTheDocument()
    typePin('1111')
    await screen.findByRole('heading', { name: p.pin.repeatTitle })
    typePin('2222')
    expect(await screen.findByText(p.pin.mismatch)).toBeInTheDocument()
    typePin('2468')
    await screen.findByRole('heading', { name: p.pin.repeatTitle })
    typePin('2468')
    expect(await screen.findByRole('heading', { name: p.titleFor('Mia') })).toBeInTheDocument()

    const app = await services.store.readJson<AppFile>(paths.app)
    // The PIN is kept only as a fixed-length hex salt and hash, which match it; nowhere else in
    // app.json does it appear. (Random hex may contain '2468' by chance, so it is left out of the
    // substring check.)
    expect(app!.pin).toStrictEqual({
      salt: expect.stringMatching(/^[0-9a-f]{32}$/),
      hash: expect.stringMatching(/^[0-9a-f]{64}$/),
    })
    expect(await checkPin('2468', app!.pin!)).toBe(true)
    expect(JSON.stringify({ ...app, pin: undefined })).not.toContain('2468')
    expect(app!.children).toHaveLength(2)

    // Closing locks it; back to Mia's home, then the PIN is asked for.
    close()
    expect(await screen.findByRole('heading', { name: de.home.greeting('Mia') })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(p.open) }))
    expect(await screen.findByRole('heading', { name: p.pin.enterTitle })).toBeInTheDocument()
    typePin('1357')
    expect(await screen.findByText(p.pin.wrong)).toBeInTheDocument()
    typePin('2468')
    expect(await screen.findByRole('heading', { name: p.titleFor('Mia') })).toBeInTheDocument()
  })

  it('shows Ben’s results: stars, streak, each topic and his latest quizzes', async () => {
    const services = await createDemoServices()
    await home(services, 'Ben')
    await openParent()
    expect(await screen.findByText('⭐ 24')).toBeInTheDocument()
    expect(screen.getByText('🔥 6')).toBeInTheDocument()
    expect(screen.getByText(p.overview.longest(6))).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: de.mastery.label('Die Römer') })).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByText(p.overview.counts(6, 0, 0))).toBeInTheDocument()
    expect(screen.getByText(p.overview.notPlayed)).toBeInTheDocument()
    const recent = within(screen.getByRole('region', { name: p.overview.recentTitle }))
    expect(recent.getAllByRole('listitem')).toHaveLength(8)
    expect(recent.getAllByText('Bruchrechnen').length).toBeGreaterThan(0)
  })

  it('changes the child’s name and avatar', async () => {
    const services = await createDemoServices()
    await home(services, 'Mia')
    await openParent()
    tab(p.tabs.profile)
    fireEvent.change(screen.getByLabelText(p.profile.nameLabel), { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: p.save }))
    expect(screen.getByText(p.profile.invalid)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(p.profile.nameLabel), { target: { value: 'Mia Sophie' } })
    fireEvent.click(screen.getByRole('button', { name: p.profile.avatarChoice('🦄') }))
    fireEvent.click(screen.getByRole('button', { name: p.save }))
    expect(await screen.findByText(p.profile.saved)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: p.titleFor('Mia Sophie') })).toBeInTheDocument()
    close()
    expect(await screen.findByRole('heading', { name: de.home.greeting('Mia Sophie') })).toBeInTheDocument()
    expect(screen.getByText('🦄')).toBeInTheDocument()
  })

  it('marks Ben’s reached goal redeemed and sets the next one, which counts from then on', async () => {
    const services = await createDemoServices()
    const { store } = services
    // Ben's goal is one star short; make it reached.
    const file = (await store.readJson<RewardsFile>(paths.rewards('ben')))!
    await store.writeJson(paths.rewards('ben'), { ...file, goal: { ...file.goal!, stars: 20 } })
    await home(services, 'Ben')
    await openParent()
    tab(p.tabs.goal)
    expect(await screen.findByText(`🎉 ${p.goal.reached('Ben')}`)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: p.goal.redeem }))
    expect(await screen.findByText(p.goal.redeemed)).toBeInTheDocument()
    // The message comes in the same render as the reloaded goal (useLoad's reload settles first),
    // so the goal is gone the moment "eingelöst" shows.
    expect(screen.getByText(p.goal.none)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: p.goal.redeem })).not.toBeInTheDocument()
    expect(screen.getByText(`✅ ${p.goal.historyItem('Kinoabend', 20, p.date(new Date().toISOString()))}`)).toBeInTheDocument()

    const form = within(screen.getByRole('form', { name: p.goal.nextTitle }))
    expect(form.getByLabelText(p.goal.starsLabel)).toHaveValue(20)
    fireEvent.change(form.getByLabelText(p.goal.nameLabel), { target: { value: 'Schwimmbad' } })
    fireEvent.change(form.getByLabelText(p.goal.starsLabel), { target: { value: '30' } })
    fireEvent.click(form.getByRole('button', { name: p.goal.set }))
    expect(await screen.findByRole('heading', { name: /Schwimmbad/ })).toBeInTheDocument()
    expect(screen.getByText(p.goal.progress(0, 30))).toBeInTheDocument()

    const saved = (await store.readJson<RewardsFile>(paths.rewards('ben')))!
    expect(saved.goal).toMatchObject({ title: 'Schwimmbad', stars: 30 })
    expect(saved.redeemed).toEqual([expect.objectContaining({ title: 'Kinoabend', stars: 20 })])
    expect(saved.badges).toEqual(file.badges)

    close()
    expect(await screen.findByText(de.rewards.goalProgress(0, 30))).toBeInTheDocument()
  })

  it('changes and removes a goal that is not reached yet', async () => {
    const services = await createDemoServices()
    await home(services, 'Mia')
    await openParent()
    tab(p.tabs.goal)
    fireEvent.click(await screen.findByRole('button', { name: p.goal.edit }))
    const form = within(screen.getByRole('form', { name: p.goal.editTitle }))
    fireEvent.change(form.getByLabelText(p.goal.starsLabel), { target: { value: '0' } })
    fireEvent.click(form.getByRole('button', { name: p.save }))
    expect(screen.getByText(p.goal.invalid)).toBeInTheDocument()
    fireEvent.change(form.getByLabelText(p.goal.starsLabel), { target: { value: '100' } })
    fireEvent.click(form.getByRole('button', { name: p.save }))
    expect(await screen.findByText(p.goal.progress(0, 100))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: p.goal.remove }))
    fireEvent.click(within(screen.getByRole('group', { name: p.goal.removeConfirm })).getByRole('button', { name: p.goal.remove }))
    expect(await screen.findByText(p.goal.none)).toBeInTheDocument()
    expect((await services.store.readJson<RewardsFile>(paths.rewards('mia')))!.goal).toBeUndefined()
  })

  it('makes an older topic "Heute", renames one and deletes one', async () => {
    const services = await createDemoServices()
    await home(services, 'Ben')
    await openParent()
    tab(p.tabs.topics)
    const row = async (title: string) =>
      within((await screen.findByRole('heading', { name: title })).closest('li')!)

    fireEvent.click((await row('Die Römer')).getByRole('button', { name: p.topics.makeToday }))
    await waitFor(async () => expect((await row('Die Römer')).getByText(p.topics.today)).toBeInTheDocument())

    fireEvent.click((await row('Bruchrechnen')).getByRole('button', { name: p.topics.rename }))
    fireEvent.change(screen.getByLabelText(p.topics.renameLabel('Bruchrechnen')), { target: { value: 'Brüche' } })
    fireEvent.click((await row('Bruchrechnen')).getByRole('button', { name: p.save }))
    expect(await screen.findByRole('heading', { name: 'Brüche' })).toBeInTheDocument()

    fireEvent.click((await row('Flüsse Europas')).getByRole('button', { name: p.topics.delete }))
    fireEvent.click(screen.getByRole('button', { name: p.topics.deleteYes }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Flüsse Europas' })).not.toBeInTheDocument())

    close()
    await screen.findByRole('heading', { name: de.home.greeting('Ben') })
    const today = within(await screen.findByRole('region', { name: de.home.todayLabel }))
    expect(today.getByRole('heading', { name: 'Die Römer' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Brüche' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Flüsse Europas' })).not.toBeInTheDocument()
    expect(await screen.findByTitle(de.rewards.starsLabel(24))).toBeInTheDocument()
  })

  it('saves, replaces and removes the Gemini key, with the note on free-tier training', async () => {
    const services = await createDemoServices()
    await home(services, 'Mia')
    await openParent()
    tab(p.tabs.settings)
    expect(await screen.findByText(p.settings.keyNone)).toBeInTheDocument()
    expect(screen.getByText(p.settings.trainingNote)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: p.save }))
    expect(screen.getByText(p.settings.keyEmpty)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(p.settings.keyLabel), { target: { value: ' AIzaSyDemoKey9876 ' } })
    fireEvent.click(screen.getByRole('button', { name: p.save }))
    expect(await screen.findByText(`✅ ${p.settings.keySaved('…9876')}`)).toBeInTheDocument()
    expect(await readGeminiKey(services.store)).toBe('AIzaSyDemoKey9876')

    fireEvent.click(screen.getByRole('button', { name: p.settings.keyRemove }))
    expect(await screen.findByText(p.settings.keyNone)).toBeInTheDocument()
    expect(await readGeminiKey(services.store)).toBeUndefined()
  })

  it('changes the PIN', async () => {
    const services = await createDemoServices()
    await home(services, 'Mia')
    await openParent('2468')
    tab(p.tabs.settings)
    fireEvent.click(await screen.findByRole('button', { name: p.settings.pinChange }))
    await screen.findByRole('heading', { name: p.pin.changeTitle })
    typePin('9753')
    await screen.findByRole('heading', { name: p.pin.repeatTitle })
    typePin('9753')
    expect(await screen.findByText(p.pin.saved)).toBeInTheDocument()
    close()
    await screen.findByRole('heading', { name: de.home.greeting('Mia') })
    await openParent('9753')
    expect(screen.getByRole('heading', { name: p.titleFor('Mia') })).toBeInTheDocument()
  })

  it('creates the child’s profile on a fresh account', async () => {
    const services = { ...(await createDemoServices()), store: new MemoryStore() }
    render(<App services={services} />)
    expect(await screen.findByText(de.profiles.none)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(p.open) }))
    await screen.findByRole('heading', { name: p.pin.setTitle })
    typePin('2468')
    await screen.findByRole('heading', { name: p.pin.repeatTitle })
    typePin('2468')
    expect(await screen.findByRole('heading', { name: p.profile.createTitle })).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(p.profile.nameLabel), { target: { value: 'Lena' } })
    fireEvent.click(screen.getByRole('button', { name: p.profile.avatarChoice('🐼') }))
    fireEvent.click(screen.getByRole('button', { name: p.profile.create }))
    expect(await screen.findByRole('heading', { name: p.titleFor('Lena') })).toBeInTheDocument()
    expect(screen.getByRole('tablist')).toBeInTheDocument()
    close()
    expect(await screen.findByRole('heading', { name: de.home.greeting('Lena') })).toBeInTheDocument()
  })
  it('shows a topic’s questions with how Ben answered them, flags one as wrong and deletes one', async () => {
    const services = await createDemoServices()
    const { store } = services
    const q = p.questions
    const bank = async () => (await store.readJson<QuestionsFile>(paths.questions('Bruchrechnen')))!.questions
    const before = await bank()
    await home(services, 'Ben')
    await openParent()
    tab(p.tabs.topics)
    fireEvent.click(await screen.findByRole('button', { name: p.topics.reviewFor('Bruchrechnen') }))
    expect(await screen.findByRole('heading', { name: q.title('Bruchrechnen') })).toBeInTheDocument()

    // Every question with its result; those Ben got wrong (in the sample week) under "Mit Fehlern".
    const filters = within(screen.getByRole('group', { name: q.filterLabel }))
    expect(filters.getByRole('button', { name: q.filterCount(q.filter.all, before.length) })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(filters.queryByRole('button', { name: new RegExp(q.filter.flagged) })).not.toBeInTheDocument()
    const wrongFilter = filters.getByRole('button', { name: new RegExp(`^${q.filter.wrong}`) })
    fireEvent.click(wrongFilter)
    const items = () => [...document.querySelectorAll<HTMLElement>('.review-item')]
    const wrongCount = items().length
    expect(wrongCount).toBeGreaterThan(0)
    expect(wrongCount).toBeLessThan(before.length)
    for (const item of items()) expect(item.textContent).toMatch(/✗ \d+× gefragt/)

    // Flag the first: it stays in the bank, marked, and is no longer asked.
    const first = items()[0]!
    const prompt = first.querySelector('.review-prompt')!.textContent!
    fireEvent.click(within(first).getByRole('button', { name: q.flagFor(prompt) }))
    expect(await screen.findByText(q.flagged)).toBeInTheDocument()
    expect(items()).toHaveLength(wrongCount - 1)
    const flagged = (await bank()).find((x) => x.prompt === prompt)!
    expect(flagged.flagged).toEqual(expect.any(String))
    expect((await loadChildTopics(store, 'ben')).find((t) => t.topic.id === 'Bruchrechnen')!.questions).not.toContainEqual(
      expect.objectContaining({ prompt }),
    )

    fireEvent.click(filters.getByRole('button', { name: q.filterCount(q.filter.flagged, 1) }))
    const [marked] = items()
    expect(items()).toHaveLength(1)
    expect(within(marked!).getByText(new RegExp(q.flaggedNote(p.date(flagged.flagged!)).slice(0, 20)))).toBeInTheDocument()
    fireEvent.click(within(marked!).getByRole('button', { name: q.unflag }))
    expect(await screen.findByText(q.unflagged)).toBeInTheDocument()
    expect((await bank()).find((x) => x.prompt === prompt)).not.toHaveProperty('flagged')

    // Delete one, after a confirmation.
    fireEvent.click(filters.getByRole('button', { name: new RegExp(`^${q.filter.all}`) }))
    const last = before.at(-1)!
    fireEvent.click(screen.getByRole('button', { name: q.deleteFor(last.prompt) }))
    fireEvent.click(screen.getByRole('button', { name: q.deleteYes }))
    expect(await screen.findByText(q.deleted)).toBeInTheDocument()
    expect(await bank()).toEqual(before.slice(0, -1))
    expect(screen.queryByText(last.prompt)).not.toBeInTheDocument()

    // Back to the topics, which count the questions left.
    fireEvent.click(screen.getByRole('button', { name: q.back }))
    const row = within((await screen.findByRole('heading', { name: 'Bruchrechnen' })).closest('li')!)
    expect(row.getByText(new RegExp(`^${before.length - 1} Fragen`))).toBeInTheDocument()
  })
})
