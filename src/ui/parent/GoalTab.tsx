import { useCallback, useState, type FormEvent } from 'react'
import { toDay } from '../../quiz/day'
import { goalInput, redeemGoal, removeGoal, setGoal, type RewardGoal } from '../../rewards/goal'
import { summarize } from '../../rewards/rewards'
import type { Child, RewardsFile } from '../../storage/files'
import { loadChildTopics } from '../../storage/progress'
import { readRewards, rewardTopics, writeRewards } from '../../storage/rewards'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { SaveNote } from './SaveNote'
import { Status } from './Status'
import { useLoad } from './useLoad'
import { useSave } from './useSave'

const t = de.parent.goal

/** The child's reward goal: its progress, "eingelöst" once reached, the next goal, the ones redeemed. */
export function GoalTab({ child }: { child: Child }) {
  const { store } = useServices()
  const load = useCallback(async () => {
    const [topics, file] = await Promise.all([loadChildTopics(store, child.id), readRewards(store, child.id)])
    return { file, summary: summarize(file, rewardTopics(topics), toDay(new Date())) }
  }, [store, child.id])
  const [state, reload] = useLoad(load)
  const [editing, setEditing] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [save, run] = useSave()

  if (state.kind !== 'ready') return <Status state={state} />
  const { summary } = state.value
  const progress = summary.goal
  const redeemed = state.value.file.redeemed ?? []

  /**
   * Reads the rewards file afresh, changes it and writes it back, so no badge is lost. The message
   * shows once the tab shows the change, so "eingelöst" never stands next to the redeemed goal.
   */
  const change = (update: (file: RewardsFile) => RewardsFile, message?: string) =>
    run(async () => {
      const file = await readRewards(store, child.id)
      await writeRewards(store, child.id, update(file))
      await reload()
      return message
    })

  const submit = async (input: { title: string; stars: number }) => {
    const ok = await change((file) => setGoal(editing ? file : removeGoal(file), input, new Date()))
    if (ok) setEditing(false)
  }

  return (
    <div className="parent-stack">
      <section className="card" aria-labelledby="goal-title">
        <h2 id="goal-title" className="section-title">
          {t.title}
        </h2>
        <p className="muted">{t.intro}</p>

        {progress && !editing && (
          <div className={`goal-admin${progress.reached ? ' goal-reached' : ''}`}>
            <p className="eyebrow">{t.current}</p>
            <h3 className="goal-title">
              <span aria-hidden="true">🎁 </span>
              {progress.goal.title}
            </h3>
            <div className="goal-row">
              <div
                className="goal-bar"
                role="progressbar"
                aria-label={de.rewards.goalBar(progress.goal.title)}
                aria-valuemin={0}
                aria-valuemax={progress.goal.stars}
                aria-valuenow={Math.min(progress.earned, progress.goal.stars)}
              >
                <span className="goal-fill" style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
              </div>
              <span className="goal-text">{t.progress(progress.earned, progress.goal.stars)}</span>
            </div>
            {progress.reached ? (
              <>
                <p className="goal-note goal-note-reached">🎉 {t.reached(child.name)}</p>
                <button
                  type="button"
                  className="button button-primary"
                  disabled={save.kind === 'saving'}
                  onClick={() => void change((file) => redeemGoal(file, new Date()), t.redeemed)}
                >
                  {t.redeem}
                </button>
              </>
            ) : (
              <p className="goal-note muted">{t.missing(progress.missing)}</p>
            )}
            {confirmRemove ? (
              <div className="confirm" role="group" aria-label={t.removeConfirm}>
                <p>{t.removeConfirm}</p>
                <div className="actions">
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={() => {
                      setConfirmRemove(false)
                      void change((file) => removeGoal(file))
                    }}
                  >
                    {t.remove}
                  </button>
                  <button type="button" className="button button-quiet" onClick={() => setConfirmRemove(false)}>
                    {de.parent.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <div className="actions">
                <button type="button" className="button button-quiet" onClick={() => setEditing(true)}>
                  {t.edit}
                </button>
                <button type="button" className="button button-quiet" onClick={() => setConfirmRemove(true)}>
                  {t.remove}
                </button>
              </div>
            )}
          </div>
        )}

        {!progress && !editing && <p className="goal-none">{t.none}</p>}
        <SaveNote state={save} />

        {(editing || !progress) && (
          <GoalForm
            key={editing ? 'edit' : `new-${redeemed.length}`}
            heading={editing ? t.editTitle : redeemed.length > 0 ? t.nextTitle : t.newTitle}
            goal={editing ? progress?.goal : undefined}
            suggestedStars={redeemed.at(-1)?.stars}
            busy={save.kind === 'saving'}
            onSubmit={(input) => void submit(input)}
            onCancel={editing ? () => setEditing(false) : undefined}
          />
        )}
      </section>

      {redeemed.length > 0 && (
        <section className="card" aria-labelledby="goal-history">
          <h2 id="goal-history" className="section-title">
            {t.historyTitle}
          </h2>
          <ul className="plain-list">
            {[...redeemed].reverse().map((goal) => (
              <li key={goal.redeemedAt}>✅ {t.historyItem(goal.title, goal.stars, de.parent.date(goal.redeemedAt))}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function GoalForm({
  heading,
  goal,
  suggestedStars,
  busy,
  onSubmit,
  onCancel,
}: {
  heading: string
  goal?: RewardGoal
  suggestedStars?: number
  busy: boolean
  onSubmit: (input: { title: string; stars: number }) => void
  onCancel?: () => void
}) {
  const [title, setTitle] = useState(goal?.title ?? '')
  const [stars, setStars] = useState(String(goal?.stars ?? suggestedStars ?? 50))
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    const input = goalInput(title, Number(stars))
    setInvalid(!input)
    if (input) onSubmit(input)
  }

  return (
    <form className="form" onSubmit={submit} aria-label={heading} noValidate>
      <h3 className="form-title">{heading}</h3>
      {goal && <p className="muted small">{t.editHint}</p>}
      <div className="form-row">
        <label className="field field-grow">
          <span className="field-label">{t.nameLabel}</span>
          <input
            className="input"
            value={title}
            maxLength={40}
            placeholder={t.namePlaceholder}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="field field-stars">
          <span className="field-label">{t.starsLabel}</span>
          <input
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            value={stars}
            onChange={(e) => setStars(e.target.value)}
          />
        </label>
      </div>
      <p className="muted small">{t.starsHint}</p>
      {invalid && (
        <p className="form-error" role="alert">
          {t.invalid}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button button-small" disabled={busy}>
          {goal ? de.parent.save : t.set}
        </button>
        {onCancel && (
          <button type="button" className="button button-quiet" onClick={onCancel}>
            {de.parent.cancel}
          </button>
        )}
      </div>
    </form>
  )
}
