import { useCallback, useState, type FormEvent } from 'react'
import { hashPin } from '../../auth/pin'
import { updateApp } from '../../storage/app'
import type { AppFile } from '../../storage/files'
import { maskKey, readGeminiKey, removeGeminiKey, writeGeminiKey } from '../../storage/geminiKey'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { useSyncStatus } from '../useSyncStatus'
import { PinSetup } from './PinSetup'
import { SaveNote } from './SaveNote'
import { Status } from './Status'
import { useLoad } from './useLoad'
import { useSave } from './useSave'

const t = de.parent.settings

/** The Gemini key (with the note on free-tier training) and changing the PIN. */
export function SettingsTab({ onAppChange }: { onAppChange: (app: AppFile) => void }) {
  return (
    <div className="parent-stack">
      <GeminiKeySection />
      <PinSection onAppChange={onAppChange} />
      <AccountSection />
    </div>
  )
}

function GeminiKeySection() {
  const { store, keyCopy } = useServices()
  const load = useCallback(() => readGeminiKey(store, keyCopy), [store, keyCopy])
  const [state, reload] = useLoad(load)
  const [replacing, setReplacing] = useState(false)
  const [value, setValue] = useState('')
  const [empty, setEmpty] = useState(false)
  const [save, run] = useSave()

  const key = state.kind === 'ready' ? state.value : undefined

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = value.trim()
    setEmpty(!trimmed)
    if (!trimmed) return
    void run(async () => {
      await writeGeminiKey(store, trimmed, keyCopy)
      setValue('')
      setReplacing(false)
      await reload()
    })
  }

  return (
    <section className="card" aria-labelledby="key-title">
      <h2 id="key-title" className="section-title">
        {t.keyTitle}
      </h2>
      <p className="muted">{t.keyIntro}</p>
      {state.kind !== 'ready' ? (
        <Status state={state} />
      ) : (
        <>
          <p className={key ? 'key-status key-status-on' : 'key-status'} role="status">
            {key ? `✅ ${t.keySaved(maskKey(key))}` : t.keyNone}
          </p>
          {key && !replacing ? (
            <div className="actions">
              <button type="button" className="button button-quiet" onClick={() => setReplacing(true)}>
                {t.keyReplace}
              </button>
              <button
                type="button"
                className="button button-quiet button-quiet-danger"
                disabled={save.kind === 'saving'}
                onClick={() =>
                  void run(async () => {
                    await removeGeminiKey(store, keyCopy)
                    await reload()
                  })
                }
              >
                {t.keyRemove}
              </button>
            </div>
          ) : (
            <form className="form" onSubmit={submit} noValidate>
              <label className="field">
                <span className="field-label">{t.keyLabel}</span>
                <input
                  className="input input-mono"
                  value={value}
                  placeholder={t.keyPlaceholder}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  onChange={(e) => setValue(e.target.value)}
                />
              </label>
              {empty && (
                <p className="form-error" role="alert">
                  {t.keyEmpty}
                </p>
              )}
              <div className="actions">
                <button type="submit" className="button button-small" disabled={save.kind === 'saving'}>
                  {de.parent.save}
                </button>
                {key && (
                  <button type="button" className="button button-quiet" onClick={() => setReplacing(false)}>
                    {de.parent.cancel}
                  </button>
                )}
              </div>
              <p className="muted small">
                {t.keyHelp}{' '}
                <a href={t.keyHelpLink} target="_blank" rel="noreferrer">
                  {t.keyHelpLinkText}
                </a>
              </p>
            </form>
          )}
          <SaveNote state={save} />
        </>
      )}
      <p className="note">{t.trainingNote}</p>
    </section>
  )
}

function PinSection({ onAppChange }: { onAppChange: (app: AppFile) => void }) {
  const { store } = useServices()
  const [changing, setChanging] = useState(false)
  const [save, run] = useSave()

  const set = (pin: string) =>
    void run(async () => {
      const hash = await hashPin(pin)
      onAppChange(await updateApp(store, (app) => ({ ...app, pin: hash })))
      setChanging(false)
      return de.parent.pin.saved
    })

  return (
    <section className="card" aria-labelledby="pin-section-title">
      <h2 id="pin-section-title" className="section-title">
        {t.pinTitle}
      </h2>
      {changing ? (
        <PinSetup heading="h2" title={de.parent.pin.changeTitle} onSet={set} onCancel={() => setChanging(false)} />
      ) : (
        <>
          <p className="muted">{t.pinIntro}</p>
          <SaveNote state={save} />
          <div className="actions">
            <button type="button" className="button button-quiet" onClick={() => setChanging(true)}>
              {t.pinChange}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** The Google account on this device and signing out (Google only, not in demo mode). */
function AccountSection() {
  const { auth, sync, signOut } = useServices()
  const status = useSyncStatus(sync)
  const [confirming, setConfirming] = useState(false)
  const [save, run] = useSave()
  const a = de.account.settings
  if (!signOut) return null

  return (
    <section className="card" aria-labelledby="account-title">
      <h2 id="account-title" className="section-title">
        {a.title}
      </h2>
      <p>
        {a.signedInAs} <strong>{auth.account?.email}</strong>
      </p>
      <p className="muted" role="status">
        {status.pending > 0 ? de.account.sync.pending(status.pending) : a.allSaved}
      </p>
      {confirming ? (
        <div className="confirm" role="group" aria-label={a.signOut}>
          <p className="confirm-title">{status.pending > 0 ? a.signOutPending(status.pending) : a.signOutConfirm}</p>
          <div className="actions">
            <button
              type="button"
              className="button button-danger"
              disabled={save.kind === 'saving'}
              onClick={() =>
                void run(async () => {
                  // Whatever can still reach Drive goes there first.
                  await sync?.flush().catch(() => false)
                  await signOut()
                })
              }
            >
              {a.signOutYes}
            </button>
            <button type="button" className="button button-quiet" onClick={() => setConfirming(false)}>
              {de.parent.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="button button-quiet" onClick={() => setConfirming(true)}>
            {a.signOut}
          </button>
        </div>
      )}
      <SaveNote state={save} />
      <p className="note">{a.signOutHint}</p>
    </section>
  )
}
