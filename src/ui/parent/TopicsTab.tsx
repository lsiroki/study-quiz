import { useCallback, useState, type FormEvent } from 'react'
import type { Child } from '../../storage/files'
import type { Topic } from '../../storage/Store'
import { loadChildTopics, type ChildTopic } from '../../storage/progress'
import { deleteTopic, makeToday, renameTopic, topicTitle, TOPIC_TITLE_MAX } from '../../storage/topics'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { SaveNote } from './SaveNote'
import { Status } from './Status'
import { useLoad } from './useLoad'
import { useSave } from './useSave'
import { QuestionsView } from './QuestionsView'
import { PendingNote } from '../upload/PendingNote'
import { UploadFlow, type UploadStart } from '../upload/UploadFlow'

const t = de.parent.topics

type Action = { kind: 'rename'; topicId: string } | { kind: 'delete'; topicId: string } | null

/**
 * The child's topics: new ones and more material (W8), their questions to check (D-29), rename,
 * delete, and which one is "Heute".
 */
export function TopicsTab({ child }: { child: Child }) {
  const { store, topUpPause } = useServices()
  const load = useCallback(() => loadChildTopics(store, child.id), [store, child.id])
  const [state, reload] = useLoad(load)
  const [action, setAction] = useState<Action>(null)
  const [save, run] = useSave()
  const [upload, setUpload] = useState<UploadStart | null>(null)
  const [review, setReview] = useState<Topic | null>(null)

  if (review) {
    const back = () => {
      setReview(null)
      void reload()
    }
    return <QuestionsView topic={review} child={child} onBack={back} />
  }
  if (upload) {
    const back = () => {
      setUpload(null)
      reload()
    }
    return <UploadFlow start={upload} audience="parent" onDone={back} onCancel={back} />
  }
  if (state.kind !== 'ready') return <Status state={state} />
  const topics = state.value
  const paused = topUpPause.get()
  const pausedNow = paused && paused.until > new Date().toISOString() ? paused : undefined

  const act = (work: () => Promise<void>) =>
    run(async () => {
      await work()
      setAction(null)
      await reload()
    })

  return (
    <section className="card" aria-labelledby="topics-title">
      <h2 id="topics-title" className="section-title">
        {t.title}
      </h2>
      <p className="muted">{t.intro}</p>
      <p className="muted">{t.topUpIntro}</p>
      {pausedNow && (
        <p className="topup-paused small" role="status">
          <span aria-hidden="true">⏸️ </span>
          {t.topUpPaused(
            t.topUpUntil(pausedNow.until),
            pausedNow.reason in t.topUpReason
              ? t.topUpReason[pausedNow.reason as keyof typeof t.topUpReason]
              : t.topUpReason.other,
          )}
        </p>
      )}
      <div className="actions">
        <button type="button" className="button button-small" onClick={() => setUpload({ kind: 'new' })}>
          {de.upload.newTopic}
        </button>
      </div>
      <SaveNote state={save} />
      {topics.length === 0 ? (
        <p className="muted">{t.none}</p>
      ) : (
        <ul className="admin-list">
          {topics.map((entry, i) => (
            <TopicRow
              key={entry.topic.id}
              entry={entry}
              isToday={i === 0}
              action={action?.topicId === entry.topic.id ? action.kind : undefined}
              busy={save.kind === 'saving'}
              onAction={(kind) => setAction(kind ? { kind, topicId: entry.topic.id } : null)}
              onRename={(title) => void act(() => renameTopic(store, entry.topic.id, title))}
              onDelete={() => void act(() => deleteTopic(store, entry.topic, new Date()))}
              onToday={() => void act(() => makeToday(store, entry.topic.id, new Date()))}
              onUpload={setUpload}
              onReview={() => setReview(entry.topic)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function TopicRow({
  entry,
  isToday,
  action,
  busy,
  onAction,
  onRename,
  onDelete,
  onToday,
  onUpload,
  onReview,
}: {
  entry: ChildTopic
  isToday: boolean
  action?: 'rename' | 'delete'
  busy: boolean
  onAction: (kind: 'rename' | 'delete' | null) => void
  onRename: (title: string) => void
  onDelete: () => void
  onToday: () => void
  onUpload: (start: UploadStart) => void
  onReview: () => void
}) {
  const { topic, questions, flagged = 0 } = entry
  return (
    <li className="admin-item">
      <div className="admin-item-head">
        <h3 className="topic-title">{topic.title}</h3>
        {isToday && <span className="chip chip-today">{t.today}</span>}
      </div>
      <p className="muted small">{t.meta(questions.length + flagged, de.parent.date(topic.createdAt), flagged)}</p>
      {topic.pending && (
        <PendingNote topic={topic} onStart={() => onUpload({ kind: 'pending', topicId: topic.id, title: topic.title })} />
      )}

      {action === 'rename' ? (
        <RenameForm title={topic.title} busy={busy} onSubmit={onRename} onCancel={() => onAction(null)} />
      ) : action === 'delete' ? (
        <div className="confirm" role="group" aria-label={t.deleteConfirm(topic.title)}>
          <p className="confirm-title">{t.deleteConfirm(topic.title)}</p>
          <p className="muted small">{t.deleteHint}</p>
          <div className="actions">
            <button type="button" className="button button-danger" disabled={busy} onClick={onDelete}>
              {t.deleteYes}
            </button>
            <button type="button" className="button button-quiet" onClick={() => onAction(null)}>
              {de.parent.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="actions" role="group" aria-label={t.actions(topic.title)}>
          {questions.length + flagged > 0 && (
            <button type="button" className="button button-small" aria-label={t.reviewFor(topic.title)} onClick={onReview}>
              {t.review}
            </button>
          )}
          {!isToday && (
            <button type="button" className="button button-small" disabled={busy} onClick={onToday}>
              {t.makeToday}
            </button>
          )}
          <button type="button" className="button button-quiet" onClick={() => onUpload({ kind: 'add', topicId: topic.id })}>
            {de.upload.addMaterial}
          </button>
          {questions.length > 0 && !topic.pending && (
            <button
              type="button"
              className="button button-quiet"
              aria-label={de.upload.topUp.startFor(topic.title)}
              onClick={() => onUpload({ kind: 'topUp', topicId: topic.id, title: topic.title })}
            >
              {de.upload.topUp.start}
            </button>
          )}
          <button type="button" className="button button-quiet" onClick={() => onAction('rename')}>
            {t.rename}
          </button>
          <button type="button" className="button button-quiet button-quiet-danger" onClick={() => onAction('delete')}>
            {t.delete}
          </button>
        </div>
      )}
    </li>
  )
}

function RenameForm({
  title,
  busy,
  onSubmit,
  onCancel,
}: {
  title: string
  busy: boolean
  onSubmit: (title: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(title)
  const [invalid, setInvalid] = useState(false)
  function submit(event: FormEvent) {
    event.preventDefault()
    const next = topicTitle(value)
    setInvalid(!next)
    if (next) onSubmit(next)
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="field">
        <span className="sr-only">{t.renameLabel(title)}</span>
        <input
          className="input"
          value={value}
          maxLength={TOPIC_TITLE_MAX}
          aria-label={t.renameLabel(title)}
          autoFocus
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      {invalid && (
        <p className="form-error" role="alert">
          {t.renameInvalid}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button button-small" disabled={busy}>
          {de.parent.save}
        </button>
        <button type="button" className="button button-quiet" onClick={onCancel}>
          {de.parent.cancel}
        </button>
      </div>
    </form>
  )
}
