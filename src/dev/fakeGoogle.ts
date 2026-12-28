import { FakeGenerator } from '../ai/FakeGenerator'
import { GeneratorError, type QuestionGenerator } from '../ai/QuestionGenerator'
import { DRIVE_FILE_SCOPE, type GisOAuth2, type TokenResponse } from '../auth/GoogleAuth'
import type { GoogleBackend } from '../services'
import { sampleMaterial, sampleTopics, sampleUploadId } from '../sample/sampleData'
import { DriveApi } from '../storage/drive/DriveApi'
import { DriveStore } from '../storage/drive/DriveStore'
import { FakeDrive } from '../storage/drive/FakeDrive'
import { SCHEMA_VERSION, paths } from '../storage/files'
import { de } from '../ui/i18n/de'
import { shiftDates } from './timeTravel'

/**
 * A simulated Google for the development server (`?google=fake`, D-25): an account picker in
 * place of Google's popup and one simulated Drive per account, kept in this browser's
 * `localStorage`, so sign-in, the Drive folder, the cache and offline can be tried and shown
 * without a Google account. `&expires=<seconds>` makes tokens expire sooner, to see the app ask
 * to connect again. A button at the bottom shows the files in the account's simulated Drive.
 * Questions come from `FakeGenerator`; a tick in the panel makes it fail as Gemini does once its
 * free quota is used up, to see how an upload copes. "Eine Woche vorspulen" moves every date in the
 * account's files a week back, to see what a week later brings (the automatic top-up, W9).
 * Only the development server has it; the built app never does.
 */
const ACCOUNTS = [
  { email: 'mia@example.com', name: 'Mia' },
  { email: 'ben@example.com', name: 'Ben' },
]

const t = de.devGoogle

export async function createFakeGoogle(): Promise<GoogleBackend> {
  const expires = Number(new URLSearchParams(location.search).get('expires')) || 3599
  const drives = new Map<string, FakeDrive>()
  // token -> email, kept like Google keeps a token valid for its hour across reloads
  const tokens = new Map<string, string>(JSON.parse(localStorage.getItem('study-quiz:fake-tokens') ?? '[]') as [string, string][])
  const granted = new Set<string>(JSON.parse(localStorage.getItem('study-quiz:fake-granted') ?? '[]') as string[])
  let seq = 0
  let shown: string | undefined

  const driveOf = (email: string) => {
    let drive = drives.get(email)
    if (!drive) {
      const account = ACCOUNTS.find((a) => a.email === email)!
      const key = `study-quiz:fake-drive:${email}`
      drive = new FakeDrive({
        ...account,
        isValidToken: (token) => tokens.get(token) === email,
        onChange: () => {
          try {
            localStorage.setItem(key, drive!.save())
          } catch (error) {
            // Photos fill localStorage quickly: the Drive then lives on until the next reload only.
            console.warn('The simulated Drive is too large to keep in localStorage', error)
          }
          renderPanel()
        },
      })
      const saved = localStorage.getItem(key)
      if (saved) drive.load(saved)
      drives.set(email, drive)
    }
    return drive
  }

  const issue = (email: string): TokenResponse => {
    const token = `fake-${email}-${++seq}-${Date.now()}`
    tokens.set(token, email)
    localStorage.setItem('study-quiz:fake-tokens', JSON.stringify([...tokens].slice(-20)))
    granted.add(email)
    localStorage.setItem('study-quiz:fake-granted', JSON.stringify([...granted]))
    shown = email
    renderPanel()
    return { access_token: token, expires_in: expires, scope: DRIVE_FILE_SCOPE }
  }

  const gis: GisOAuth2 = {
    initTokenClient: (cfg) => ({
      requestAccessToken: (overrides = {}) => {
        const hint = overrides.login_hint
        if (overrides.prompt === '' && hint && granted.has(hint)) {
          setTimeout(() => cfg.callback(issue(hint)), 400) // Google's popup opens and closes by itself
          return
        }
        void choose().then((email) =>
          email ? cfg.callback(issue(email)) : cfg.error_callback?.({ type: 'popup_closed' }),
        )
      },
    }),
  }

  const fetchFake: typeof fetch = async (input, init) => {
    await new Promise((resolve) => setTimeout(resolve, 150))
    if (!navigator.onLine) throw new TypeError('Failed to fetch')
    const auth = new Headers(init?.headers).get('Authorization')?.replace(/^Bearer /, '') ?? ''
    const email = tokens.get(auth)
    if (!email) return new Response(JSON.stringify({ error: { code: 401, message: 'Invalid Credentials' } }), { status: 401 })
    return driveOf(email).fetch(input, init)
  }

  // Gemini stand-in: practice questions, or a used-up quota while the panel's tick is set.
  const fake = new FakeGenerator({ delayMs: 2500 })
  // Kept for the tab's session, so it holds over "Eine Woche vorspulen", which reloads the page.
  let quotaUsedUp = sessionStorage.getItem('study-quiz:fake-quota') === '1'
  const generator: QuestionGenerator = {
    checkReady: () => fake.checkReady(),
    generate: async (request, options) => {
      if (!quotaUsedUp) return fake.generate(request, options)
      await new Promise((resolve) => setTimeout(resolve, 1500))
      throw new GeneratorError('quota', '429 RESOURCE_EXHAUSTED (simulated)')
    },
  }

  // The panel listing the signed-in account's simulated Drive.
  const panel = document.createElement('details')
  panel.className = 'fake-drive'
  document.body.append(panel)
  function renderPanel() {
    const email = shown ?? ACCOUNTS.find((a) => granted.has(a.email))?.email
    const paths = email ? driveOf(email).paths() : []
    panel.replaceChildren()
    const summary = document.createElement('summary')
    summary.textContent = t.panel(paths.length)
    const list = document.createElement('pre')
    list.textContent = email ? `${email}\n\n${paths.join('\n') || t.empty}` : t.empty
    panel.append(summary, list)
    if (email) {
      const seed = document.createElement('button')
      seed.type = 'button'
      seed.className = 'button button-quiet'
      seed.textContent = t.seed
      seed.onclick = () => void seedTopics(email).then(() => location.reload())
      const quota = document.createElement('label')
      quota.className = 'fake-quota'
      const tick = document.createElement('input')
      tick.type = 'checkbox'
      tick.checked = quotaUsedUp
      tick.onchange = () => {
        quotaUsedUp = tick.checked
        sessionStorage.setItem('study-quiz:fake-quota', quotaUsedUp ? '1' : '0')
      }
      quota.append(tick, ` ${t.quota}`)
      const week = document.createElement('button')
      week.type = 'button'
      week.className = 'button button-quiet'
      week.textContent = t.weekLater
      week.title = t.weekLaterTitle
      week.onclick = () => {
        weekLater(email)
        location.reload()
      }
      panel.append(seed, week, quota)
    }
  }

  /** Puts the sample topics, with a stand-in page each as material, into the account's simulated Drive. */
  async function seedTopics(email: string) {
    const token = issue(email).access_token!
    const store = new DriveStore(new DriveApi({ getToken: async () => token, fetch: driveOf(email).fetch }))
    for (const sample of sampleTopics) {
      const { id, topic, questions } = sample
      await store.writeJson(paths.topic(id), topic)
      await store.writeJson(paths.questions(id), { version: SCHEMA_VERSION, questions })
      await store.uploadMaterial(id, sampleUploadId(sample), [sampleMaterial(topic.title)])
    }
  }

  /** Moves every date in the account's files a week back, as if a week had passed. */
  function weekLater(email: string) {
    const drive = driveOf(email)
    for (const path of drive.paths()) {
      if (!path.endsWith('.json') || path.includes('/settings/')) continue
      const text = drive.text(path)
      if (text) drive.setText(path, JSON.stringify(shiftDates(JSON.parse(text), -7)))
    }
    localStorage.setItem(`study-quiz:fake-drive:${email}`, drive.save())
  }
  renderPanel()

  return { loadGis: async () => gis, fetch: fetchFake, simulated: true, generator }
}

/** The account picker standing in for Google's popup. */
function choose(): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.className = 'fake-google'
    const title = document.createElement('h2')
    title.textContent = t.chooseTitle
    const note = document.createElement('p')
    note.className = 'muted small'
    note.textContent = t.chooseNote
    dialog.append(title, note)
    const close = (value: string | null) => {
      dialog.close()
      dialog.remove()
      resolve(value)
    }
    for (const account of ACCOUNTS) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'button button-secondary'
      button.textContent = `${account.name} · ${account.email}`
      button.onclick = () => close(account.email)
      dialog.append(button)
    }
    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'button button-quiet'
    cancel.textContent = t.cancel
    cancel.onclick = () => close(null)
    dialog.append(cancel)
    dialog.addEventListener('cancel', () => close(null))
    document.body.append(dialog)
    dialog.showModal()
  })
}
