import { useState, type FormEvent } from 'react'
import { childName, CHILD_NAME_MAX, newChildId, saveChild } from '../../storage/app'
import type { AppFile, Child } from '../../storage/files'
import { classes } from '../classes'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { SaveNote } from './SaveNote'
import { useSave } from './useSave'

/** The avatars to pick from (emoji, no words). */
const AVATARS = ['🦊', '🐢', '🐼', '🦁', '🐯', '🐸', '🐵', '🐧', '🦄', '🐙', '🦉', '🐨', '🐰', '🐶', '🐱', '🦖'] as const

const t = de.parent.profile

/** The child's name and avatar; without a child yet, it creates one. */
export function ProfileTab({ child, onSaved }: { child?: Child; onSaved: (app: AppFile) => void }) {
  const { store, demo, auth } = useServices()
  const [name, setName] = useState(child?.name ?? '')
  const [avatar, setAvatar] = useState(child?.avatar ?? AVATARS[0])
  const [invalid, setInvalid] = useState(false)
  const [save, run] = useSave()

  function submit(event: FormEvent) {
    event.preventDefault()
    const checked = childName(name)
    setInvalid(!checked)
    if (!checked) return
    void run(async () => {
      // On Google, the profile belongs to the signed-in account (D-20).
      const email = !demo && auth.account ? { email: auth.account.email } : {}
      const app = await saveChild(store, { ...child, id: child?.id ?? newChildId(), name: checked, avatar, ...email })
      onSaved(app)
      return t.saved
    })
  }

  return (
    <section className="card" aria-labelledby="profile-title">
      <h2 id="profile-title" className="section-title">
        {child ? t.title : t.createTitle}
      </h2>
      {!child && <p className="muted">{t.createIntro}</p>}
      <form className="form" onSubmit={submit} noValidate>
        <label className="field">
          <span className="field-label">{t.nameLabel}</span>
          <input className="input" value={name} maxLength={CHILD_NAME_MAX} onChange={(e) => setName(e.target.value)} />
        </label>
        <fieldset className="field avatar-field">
          <legend className="field-label">{t.avatarLabel}</legend>
          <div className="avatar-grid">
            {AVATARS.map((option) => (
              <button
                key={option}
                type="button"
                className={classes('avatar-option', option === avatar && 'avatar-option-on')}
                aria-label={t.avatarChoice(option)}
                aria-pressed={option === avatar}
                onClick={() => setAvatar(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </fieldset>
        {invalid && (
          <p className="form-error" role="alert">
            {t.invalid}
          </p>
        )}
        <SaveNote state={save} />
        <div className="actions">
          <button type="submit" className="button button-small" disabled={save.kind === 'saving'}>
            {child ? de.parent.save : t.create}
          </button>
        </div>
      </form>
    </section>
  )
}
