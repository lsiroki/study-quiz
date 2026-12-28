import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FakeGenerator } from '../../ai/FakeGenerator'
import { GeneratorError, type QuestionGenerator } from '../../ai/QuestionGenerator'
import { createDemoServices, type Services } from '../../services'
import { paths, type QuestionsFile } from '../../storage/files'
import { App } from '../App'
import { de } from '../i18n/de'

// jsdom has no canvas: a photo "scales" to a small JPEG.
vi.mock('../../upload/images', () => ({
  scaleImage: async () => new Blob(['jpeg'], { type: 'image/jpeg' }),
}))

const t = de.upload

// Nor object URLs, which the thumbnails use.
URL.createObjectURL = () => 'blob:thumbnail'
URL.revokeObjectURL = () => {}

async function services(generator: QuestionGenerator = new FakeGenerator()): Promise<Services> {
  return { ...(await createDemoServices()), generator }
}

async function home(s: Services, name = 'Mia') {
  render(<App services={s} />)
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }))
  await screen.findByRole('heading', { name: de.home.greeting(name) })
}

const photo = (name = 'image.jpg') => new File(['photo'], name, { type: 'image/jpeg' })

/** Opens the parent area from the home screen, setting the PIN (first use). */
async function openParent() {
  // Once the home screen has loaded, so the button is the one that stays.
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

function pick(files: File[]) {
  fireEvent.change(screen.getByLabelText(new RegExp(t.pick)), { target: { files } })
}

describe('upload', () => {
  it('lets the child make a new topic from photos, which becomes "Heute"', async () => {
    const s = await services()
    await home(s)
    const entry = within(screen.getByRole('region', { name: t.homeTitle }))
    fireEvent.click(entry.getByRole('button', { name: new RegExp(t.newTopic) }))
    await screen.findByRole('heading', { name: t.newTitle })

    fireEvent.change(screen.getByLabelText(t.titleLabel), { target: { value: '  Der   Wasserkreislauf ' } })
    pick([photo(), photo(), new File(['x'], 'notes.txt', { type: 'text/plain' })])
    expect(await screen.findByText(t.problem.unsupported('notes.txt'))).toBeInTheDocument()
    expect(await screen.findByText(t.page(2))).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(t.preparing)).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: t.remove(t.page(2)) }))
    expect(screen.queryByText(t.page(2))).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.start) }))
    expect(await screen.findByRole('heading', { name: t.doneTitle })).toBeInTheDocument()
    expect(screen.getByText(t.doneText(30, 'Der Wasserkreislauf'))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: t.doneChild }))
    const today = within(await screen.findByRole('region', { name: de.home.todayLabel }))
    expect(today.getByRole('heading', { name: 'Der Wasserkreislauf' })).toBeInTheDocument()
    expect(today.getByRole('button', { name: de.home.startQuiz(10) })).toBeInTheDocument()
    const material = await s.store.listMaterial('Der Wasserkreislauf')
    expect(material.map((m) => m.name)).toEqual(['01-seite.jpg'])
  })

  it('asks for a name before starting', async () => {
    await home(await services())
    fireEvent.click(within(screen.getByRole('region', { name: t.homeTitle })).getByRole('button', { name: new RegExp(t.newTopic) }))
    pick([photo()])
    await waitFor(() => expect(screen.queryByText(t.preparing)).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.start) }))
    expect(await screen.findByText(t.titleInvalid)).toBeInTheDocument()
  })

  it('tells the child to ask a parent for the key, before saving anything', async () => {
    const noKey: QuestionGenerator = {
      checkReady: async () => {
        throw new GeneratorError('no-key')
      },
      generate: async () => [],
    }
    const s = await services(noKey)
    await home(s)
    fireEvent.click(within(screen.getByRole('region', { name: t.homeTitle })).getByRole('button', { name: new RegExp(t.newTopic) }))
    fireEvent.change(screen.getByLabelText(t.titleLabel), { target: { value: 'Vulkane' } })
    pick([photo()])
    await waitFor(() => expect(screen.queryByText(t.preparing)).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.start) }))
    expect(await screen.findByRole('alert')).toHaveTextContent(t.error['no-key'].child)
    expect(screen.queryByText(t.savedNote)).not.toBeInTheDocument()
    // "Zurück" keeps the pages for another try.
    fireEvent.click(screen.getByRole('button', { name: t.back }))
    expect(await screen.findByText(t.page(1))).toBeInTheDocument()
    expect((await s.store.listTopics()).map((topic) => topic.title)).not.toContain('Vulkane')
  })

  it('keeps material whose questions failed, and the parent makes them later', async () => {
    const fake = new FakeGenerator()
    let quota = true
    const generator: QuestionGenerator = {
      checkReady: async () => {},
      generate: async (request, options) => {
        if (quota) throw new GeneratorError('quota')
        return fake.generate(request, options)
      },
    }
    const s = await services(generator)
    await home(s, 'Ben')
    fireEvent.click(within(screen.getByRole('region', { name: t.homeTitle })).getByRole('button', { name: new RegExp(t.addMaterial) }))
    await screen.findByRole('heading', { name: t.addTitle })
    fireEvent.change(await screen.findByLabelText(t.topicLabel), { target: { value: 'Die Römer' } })
    pick([photo()])
    await waitFor(() => expect(screen.queryByText(t.preparing)).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.start) }))
    expect(await screen.findByRole('alert')).toHaveTextContent(t.error.quota)
    expect(screen.getByText(t.savedNote)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: t.later }))

    // The parent area's topics show it, and the questions are made from the saved material.
    await openParent()
    fireEvent.click(await screen.findByRole('tab', { name: new RegExp(de.parent.tabs.topics) }))
    quota = false
    fireEvent.click(await screen.findByRole('button', { name: t.pendingTitleFor('Die Römer') }))
    expect(await screen.findByText(t.doneText(30, 'Die Römer'))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: t.doneParent }))
    expect(await screen.findByRole('heading', { name: de.parent.topics.title })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t.pendingTitleFor('Die Römer') })).not.toBeInTheDocument()
    const bank = await s.store.readJson<QuestionsFile>(paths.questions('Die Römer'))
    expect(bank!.questions).toHaveLength(36)
  })

  it('lets the parent add material to a topic from its row', async () => {
    const s = await services()
    await home(s)
    await openParent()
    fireEvent.click(await screen.findByRole('tab', { name: new RegExp(de.parent.tabs.topics) }))
    const row = within(await screen.findByRole('group', { name: de.parent.topics.actions('Bruchrechnen') }))
    fireEvent.click(row.getByRole('button', { name: t.addMaterial }))
    expect(await screen.findByText(t.addTo('Bruchrechnen'))).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(new RegExp(t.pick)), {
      target: { files: [new File(['%PDF'], 'Arbeitsblatt.pdf', { type: 'application/pdf' })] },
    })
    expect(await screen.findByText(t.pdf(1))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.start) }))
    fireEvent.click(await screen.findByRole('button', { name: t.doneParent }))
    // Bruchrechnen is "Heute" now.
    await waitFor(() => {
      const first = document.querySelector<HTMLElement>('.admin-item')
      expect(first).not.toBeNull()
      expect(within(first!).getByRole('heading', { name: 'Bruchrechnen' })).toBeInTheDocument()
      expect(within(first!).getByText(de.parent.topics.today)).toBeInTheDocument()
    })
    expect((await s.store.listMaterial('Bruchrechnen')).map((m) => m.name)).toEqual(['01-seite.svg', '01-Arbeitsblatt.pdf'])
  })
})
