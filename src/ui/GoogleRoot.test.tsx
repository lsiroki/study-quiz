import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRIVE_FILE_SCOPE, type GisOAuth2, type TokenResponse } from '../auth/GoogleAuth'
import { AccountGate, createGoogleAuth, type GoogleBackend } from '../services'
import { FakeDrive } from '../storage/drive/FakeDrive'
import { GoogleRoot } from './GoogleRoot'
import { de } from './i18n/de'

const a = de.account
const p = de.parent

/**
 * Google, simulated: the token client answers each request with the next of `answers` (a token,
 * or an error type such as `popup_closed`), and Drive is a `FakeDrive` that takes those tokens.
 */
function fakeGoogle() {
  const drive = new FakeDrive({ email: 'mia@example.com', name: 'Mia' })
  const answers: (string | { errorType: string })[] = []
  const requests: { prompt?: string; login_hint?: string }[] = []
  let seq = 0
  const gis: GisOAuth2 = {
    initTokenClient: (config) => ({
      requestAccessToken: (overrides = {}) => {
        requests.push(overrides)
        const next = answers.shift() ?? `token-${++seq}`
        const response: TokenResponse | undefined =
          typeof next === 'string' ? { access_token: next, expires_in: 3599, scope: DRIVE_FILE_SCOPE } : undefined
        queueMicrotask(() =>
          response ? config.callback(response) : config.error_callback?.({ type: (next as { errorType: string }).errorType }),
        )
      },
    }),
  }
  const backend: GoogleBackend = { loadGis: async () => gis, fetch: drive.fetch }
  return { drive, answers, requests, backend }
}

function start(google = fakeGoogle()) {
  const gate = new AccountGate(google.backend, { auth: createGoogleAuth(google.backend, localStorage) })
  render(<GoogleRoot gate={gate} />)
  return { ...google, gate }
}

function typePin(pin: string) {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}

async function setUpChild() {
  fireEvent.click(screen.getByRole('button', { name: a.signIn }))
  expect(await screen.findByText(de.profiles.none)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: new RegExp(p.open) }))
  await screen.findByRole('heading', { name: p.pin.setTitle })
  typePin('2468')
  await screen.findByRole('heading', { name: p.pin.repeatTitle })
  typePin('2468')
  fireEvent.change(await screen.findByLabelText(p.profile.nameLabel), { target: { value: 'Mia' } })
  fireEvent.click(screen.getByRole('button', { name: p.profile.create }))
  expect(await screen.findByRole('heading', { name: p.titleFor('Mia') })).toBeInTheDocument()
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the app with Google', () => {
  it('signs in on a new device, creates the folder in the child’s Drive and keeps the profile there', async () => {
    const { drive, requests } = start()
    expect(screen.getByRole('heading', { name: a.welcome })).toBeInTheDocument()
    expect(screen.queryByText(de.app.demoBadge)).not.toBeInTheDocument()
    await setUpChild()
    expect(requests[0]).toEqual({ prompt: 'select_account' })
    await vi.waitFor(() => expect(drive.text('Study Quiz/app.json')).toContain('"Mia"'))
    const app = JSON.parse(drive.text('Study Quiz/app.json')!)
    expect(app.children).toEqual([expect.objectContaining({ name: 'Mia', email: 'mia@example.com' })])
    expect(app.pin.hash).toEqual(expect.any(String))
    fireEvent.click(screen.getByRole('button', { name: p.close }))
    expect(await screen.findByRole('heading', { name: de.home.greeting('Mia') })).toBeInTheDocument()
  })

  it('on another device, finds the child’s folder by name after the sign-in', async () => {
    const first = start()
    await setUpChild()
    await vi.waitFor(() => expect(first.drive.text('Study Quiz/app.json')).toContain('"Mia"'))
    // The new device has nothing of the first one: no account, no cache, no key copy.
    const state = first.gate.current
    await act(async () => {
      if (state.kind === 'ready') await state.services.signOut!()
    })
    expect(localStorage.length).toBe(0)
    cleanup()

    start({ ...fakeGoogle(), drive: first.drive, backend: { ...first.backend } })
    fireEvent.click(await screen.findByRole('button', { name: a.signIn }))
    expect(await screen.findByRole('heading', { name: de.home.greeting('Mia') })).toBeInTheDocument()
    expect(first.drive.paths().filter((path) => path === 'Study Quiz/')).toHaveLength(1)
  })

  it('says why a sign-in failed', async () => {
    const google = fakeGoogle()
    google.answers.push({ errorType: 'popup_failed_to_open' })
    start(google)
    fireEvent.click(screen.getByRole('button', { name: a.signIn }))
    expect(await screen.findByText(a.failure['popup-blocked'])).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: a.signIn }))
    expect(await screen.findByText(de.profiles.none)).toBeInTheDocument()
  })

  it('the next day, continues as the remembered child with one tap', async () => {
    const first = start()
    await setUpChild()
    await vi.waitFor(() => expect(first.drive.text('Study Quiz/app.json')).toContain('"Mia"'))
    cleanup()

    vi.useFakeTimers({ now: Date.now() + 20 * 60 * 60 * 1000, toFake: ['Date'] })
    const again = start({ ...fakeGoogle(), drive: first.drive, backend: first.backend, requests: first.requests })
    expect(screen.getByText(a.continueAs('mia@example.com'))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: a.continue }))
    expect(await screen.findByRole('heading', { name: de.home.greeting('Mia') })).toBeInTheDocument()
    expect(again.requests.at(-1)).toEqual({ prompt: '', login_hint: 'mia@example.com' })
  })

  it('signs out from the parent area, removing the device’s copy, and the data stays in Drive', async () => {
    const { drive } = start()
    await setUpChild()
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(p.tabs.settings) }))
    const section = within(screen.getByRole('region', { name: a.settings.title }))
    expect(section.getByText('mia@example.com')).toBeInTheDocument()
    expect(await section.findByText(a.settings.allSaved)).toBeInTheDocument()
    fireEvent.click(section.getByRole('button', { name: a.settings.signOut }))
    fireEvent.click(section.getByRole('button', { name: a.settings.signOutYes }))
    expect(await screen.findByRole('heading', { name: a.welcome })).toBeInTheDocument()
    expect(localStorage.length).toBe(0)
    expect(drive.text('Study Quiz/app.json')).toContain('"Mia"')
  })

  it('keeps changes while offline and writes them to Drive once back online', async () => {
    const { drive } = start()
    await setUpChild()
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(p.tabs.settings) }))
    await screen.findByLabelText(p.settings.keyLabel)
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    drive.offline = true
    act(() => void window.dispatchEvent(new Event('offline')))
    fireEvent.change(screen.getByLabelText(p.settings.keyLabel), { target: { value: 'AIzaOffline1234' } })
    fireEvent.click(screen.getByRole('button', { name: p.save }))
    expect(await screen.findByText(a.sync.pendingOffline(1))).toBeInTheDocument()
    expect(await screen.findByText(`✅ ${p.settings.keySaved('…1234')}`)).toBeInTheDocument()
    expect(drive.text('Study Quiz/settings/gemini-key.json')).toBeUndefined()

    onLine.mockReturnValue(true)
    drive.offline = false
    act(() => void window.dispatchEvent(new Event('online')))
    await vi.waitFor(() => expect(drive.text('Study Quiz/settings/gemini-key.json')).toContain('AIzaOffline1234'))
    expect(screen.queryByText(a.sync.pendingOffline(1))).not.toBeInTheDocument()
    onLine.mockRestore()
  })

  it('when Google needs a tap for a new token, keeps the changes and offers to connect', async () => {
    const google = fakeGoogle()
    const { drive } = start(google)
    await setUpChild()
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(p.tabs.settings) }))
    await screen.findByLabelText(p.settings.keyLabel)
    // An hour later the silent refresh fails (the child closed Google's popup, say).
    vi.useFakeTimers({ now: Date.now() + 60 * 60 * 1000, toFake: ['Date'] })
    google.answers.push({ errorType: 'popup_closed' })
    fireEvent.change(screen.getByLabelText(p.settings.keyLabel), { target: { value: 'AIzaLater5678' } })
    fireEvent.click(screen.getByRole('button', { name: p.save }))
    const banner = await screen.findByText(new RegExp(a.sync.signinNeeded))
    expect(banner).toHaveTextContent(a.sync.pending(1))
    expect(drive.text('Study Quiz/settings/gemini-key.json')).toBeUndefined()

    fireEvent.click(screen.getByRole('button', { name: a.sync.connect }))
    await vi.waitFor(() => expect(drive.text('Study Quiz/settings/gemini-key.json')).toContain('AIzaLater5678'))
    await vi.waitFor(() => expect(screen.queryByText(new RegExp(a.sync.signinNeeded))).not.toBeInTheDocument())
  })
})
