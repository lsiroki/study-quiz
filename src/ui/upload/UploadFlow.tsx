import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import type { Topic, MaterialInput } from '../../storage/Store'
import { topicTitle, TOPIC_TITLE_MAX } from '../../storage/topics'
import { kindOf, MAX_FILES, prepareFile, PrepareError, type FileKind } from '../../upload/material'
import {
  generatePending,
  UploadFailure,
  uploadMaterial,
  type UploadResult,
  type UploadStep,
  type UploadTarget,
} from '../../upload/upload'
import { classes } from '../classes'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { topUpTopic } from '../../upload/topUp'
import { errorMessage, progressOf, stepText, type Audience } from './progress'

const t = de.upload

/** What the flow starts with: a new topic, material for a topic, or the questions still missing. */
export type UploadStart =
  | { kind: 'new' }
  | { kind: 'add'; topicId?: string }
  | { kind: 'pending'; topicId: string; title: string }
  /** "Neue Fragen erzeugen" (W9): about 30 more questions from the topic's saved material. */
  | { kind: 'topUp'; topicId: string; title: string }

export type { Audience } from './progress'

interface Page {
  key: number
  name: string
  kind: FileKind
  input?: MaterialInput
  /** A thumbnail of a prepared photo. */
  url?: string
}

type Phase =
  | { kind: 'compose' }
  | { kind: 'working'; step?: UploadStep }
  | { kind: 'done'; result: UploadResult }
  | { kind: 'failed'; failure: UploadFailure }

/**
 * "Neues Thema" and "Material hinzufügen" (W8, D-27): photos from the camera or picked as files,
 * several pages at once, PDFs; then saving, generating with a progress bar, and the result, or a
 * friendly message with "Nochmal versuchen" when it failed.
 */
export function UploadFlow({
  start,
  audience,
  onDone,
  onCancel,
}: {
  start: UploadStart
  audience: Audience
  onDone: (result: UploadResult) => void
  onCancel: () => void
}) {
  const { store, generator, topUpPause } = useServices()
  const [topics, setTopics] = useState<Topic[] | null>(null)
  const [topicId, setTopicId] = useState(start.kind === 'add' ? (start.topicId ?? '') : '')
  const [title, setTitle] = useState('')
  const [titleInvalid, setTitleInvalid] = useState(false)
  const [pages, setPages] = useState<Page[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const startsRight = start.kind === 'pending' || start.kind === 'topUp'
  const [phase, setPhase] = useState<Phase>(startsRight ? { kind: 'working' } : { kind: 'compose' })
  const nextKey = useRef(1)
  const urls = useRef(new Set<string>())

  useEffect(() => {
    if (start.kind !== 'add') return
    let cancelled = false
    store.listTopics().then(
      (list) => {
        if (cancelled) return
        setTopics(list)
        setTopicId((id) => id || list[0]?.id || '')
      },
      (error: unknown) => {
        console.error(error)
        if (!cancelled) setTopics([])
      },
    )
    return () => {
      cancelled = true
    }
  }, [store, start.kind])

  // Thumbnails go with the flow.
  useEffect(() => {
    const kept = urls.current
    return () => kept.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const run = useCallback(
    (work: (onStep: (step: UploadStep) => void) => Promise<UploadResult>) => {
      setPhase({ kind: 'working' })
      const onStep = (step: UploadStep) => setPhase({ kind: 'working', step })
      work(onStep).then(
        (result) => setPhase({ kind: 'done', result }),
        (error: unknown) => {
          console.error(error)
          setPhase({ kind: 'failed', failure: error instanceof UploadFailure ? error : new UploadFailure(error, false) })
        },
      )
    },
    [],
  )

  const deps = { store, generator }
  const retryPending = (id: string) => run((onStep) => generatePending(deps, id, onStep))
  const topUpWork = useCallback(
    (id: string) => async (onStep: (step: UploadStep) => void) => {
      const result = await topUpTopic({ store, generator }, id, onStep)
      topUpPause.set(undefined) // Gemini works again: the automatic top-up need not wait
      return result
    },
    [store, generator, topUpPause],
  )

  // "Fragen jetzt erzeugen" and "Neue Fragen erzeugen" start right away.
  const startedRight = useRef(false)
  useEffect(() => {
    if ((start.kind !== 'pending' && start.kind !== 'topUp') || startedRight.current) return
    startedRight.current = true
    const { topicId } = start
    run(start.kind === 'topUp' ? topUpWork(topicId) : (onStep) => generatePending({ store, generator }, topicId, onStep))
  }, [start, run, topUpWork, store, generator])

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    const found: string[] = []
    const room = MAX_FILES - pages.length
    if (files.length > room) found.push(t.tooMany(MAX_FILES))
    const added: { page: Page; file: File }[] = []
    for (const file of files.slice(0, Math.max(0, room))) {
      const kind = kindOf(file)
      if (!kind) {
        found.push(t.problem.unsupported(file.name))
        continue
      }
      added.push({ page: { key: nextKey.current++, name: file.name, kind }, file })
    }
    setProblems(found)
    if (added.length === 0) return
    setPages((list) => [...list, ...added.map((a) => a.page)])
    for (const { page, file } of added) {
      prepareFile(file).then(
        (input) => {
          const url = page.kind === 'image' ? URL.createObjectURL(input.data) : undefined
          if (url) urls.current.add(url)
          setPages((list) => list.map((p) => (p.key === page.key ? { ...p, input, ...(url ? { url } : {}) } : p)))
        },
        (error: unknown) => {
          setPages((list) => list.filter((p) => p.key !== page.key))
          const problem = error instanceof PrepareError ? error.problem : 'unreadable'
          setProblems((list) => [...list, t.problem[problem](page.name)])
        },
      )
    }
  }

  function remove(page: Page) {
    if (page.url) {
      URL.revokeObjectURL(page.url)
      urls.current.delete(page.url)
    }
    setPages((list) => list.filter((p) => p.key !== page.key))
  }

  const target = (): UploadTarget | undefined => {
    if (start.kind === 'new') {
      const name = topicTitle(title)
      return name ? { kind: 'new', title: name } : undefined
    }
    return topicId ? { kind: 'existing', topicId } : undefined
  }

  function submit(event?: FormEvent) {
    event?.preventDefault()
    const to = target()
    setTitleInvalid(start.kind === 'new' && !to)
    const inputs = pages.map((p) => p.input).filter((input): input is MaterialInput => !!input)
    if (!to || inputs.length === 0 || inputs.length < pages.length) return
    run((onStep) => uploadMaterial(deps, to, inputs, onStep))
  }

  function retry(failure: UploadFailure) {
    if (start.kind === 'topUp') run(topUpWork(start.topicId))
    else if (failure.saved && failure.topicId) retryPending(failure.topicId)
    else submit()
  }

  const heading = start.kind === 'new' ? t.newTitle : t.addTitle

  switch (phase.kind) {
    case 'working':
      // A new step starts its bar's creeping anew.
      return (
        <Working
          key={JSON.stringify(phase.step ?? null)}
          step={phase.step}
          title={start.kind === 'topUp' ? t.topUp.workingTitle : t.workingTitle}
        />
      )
    case 'done':
      return (
        <section className="card upload upload-done" aria-labelledby="upload-done-title">
          <p className="upload-emoji" aria-hidden="true">
            🎉
          </p>
          <h1 id="upload-done-title">{t.doneTitle}</h1>
          <p className="upload-lead">{t.doneText(phase.result.added, phase.result.title)}</p>
          <p className="muted">{start.kind === 'topUp' ? t.topUp.doneHint : t.doneToday}</p>
          <button type="button" className="button button-primary" onClick={() => onDone(phase.result)}>
            {audience === 'child' ? t.doneChild : t.doneParent}
          </button>
        </section>
      )
    case 'failed': {
      const { failure } = phase
      const message = errorMessage(failure.code, audience)
      return (
        <section className="card upload upload-failed" aria-labelledby="upload-failed-title">
          <p className="upload-emoji" aria-hidden="true">
            😕
          </p>
          <h1 id="upload-failed-title">{t.failedTitle}</h1>
          <p className="upload-lead" role="alert">
            {message}
          </p>
          {failure.saved && <p className="muted">{t.savedNote}</p>}
          {failure.message && (
            <details className="upload-details">
              <summary>{t.details}</summary>
              <code>{failure.message}</code>
            </details>
          )}
          <button type="button" className="button button-primary" onClick={() => retry(failure)}>
            {t.retry}
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => (failure.saved || startsRight ? onCancel() : setPhase({ kind: 'compose' }))}
          >
            {failure.saved || startsRight ? t.later : t.back}
          </button>
        </section>
      )
    }
    case 'compose':
      break
  }

  const preparing = pages.some((p) => !p.input)
  const fixedTopic = start.kind === 'add' ? start.topicId : undefined
  const chosen = fixedTopic ? topics?.find((topic) => topic.id === fixedTopic) : undefined
  return (
    <form className="upload" onSubmit={submit} noValidate aria-labelledby="upload-title">
      <div className="upload-head">
        <h1 id="upload-title">{heading}</h1>
        {chosen && <p className="muted">{t.addTo(chosen.title)}</p>}
      </div>

      {start.kind === 'new' && (
        <section className="card">
          <label className="field">
            <span className="field-label">{t.titleLabel}</span>
            <input
              className="input"
              value={title}
              maxLength={TOPIC_TITLE_MAX}
              placeholder={t.titlePlaceholder}
              autoFocus
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          {titleInvalid && (
            <p className="form-error" role="alert">
              {t.titleInvalid}
            </p>
          )}
        </section>
      )}

      {start.kind === 'add' && !fixedTopic && (
        <section className="card">
          <label className="field">
            <span className="field-label">{t.topicLabel}</span>
            <select className="input" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              {(topics ?? []).map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.title}
                </option>
              ))}
            </select>
          </label>
        </section>
      )}

      <section className="card" aria-labelledby="pages-title">
        <h2 id="pages-title" className="section-title">
          {t.pagesTitle}
        </h2>
        <p className="muted">{t.pagesIntro}</p>
        <div className="upload-pickers">
          <label className="button button-secondary file-button">
            <span aria-hidden="true">📷</span>
            {t.camera}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
          </label>
          <label className="button button-secondary file-button">
            <span aria-hidden="true">🖼️</span>
            {t.pick}
            <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={pick} />
          </label>
        </div>
        {problems.map((problem) => (
          <p key={problem} className="form-error" role="alert">
            {problem}
          </p>
        ))}
        {pages.length === 0 ? (
          <p className="hint hint-left">{t.pagesNone}</p>
        ) : (
          <>
            <ol className="upload-pages">
              {labelPages(pages).map(({ page, label }) => (
                <li key={page.key} className={classes('upload-page', !page.input && 'upload-page-busy')}>
                  <div className="upload-thumb">
                    {page.url ? (
                      <img src={page.url} alt="" />
                    ) : (
                      <span className="upload-thumb-icon" aria-hidden="true">
                        {page.kind === 'pdf' ? '📄' : '⏳'}
                      </span>
                    )}
                  </div>
                  <span className="upload-page-label">{label}</span>
                  {page.kind === 'pdf' && <span className="upload-page-name">{page.name}</span>}
                  {!page.input && <span className="upload-page-name">{t.preparing}</span>}
                  <button
                    type="button"
                    className="upload-remove"
                    aria-label={t.remove(label)}
                    title={t.remove(label)}
                    onClick={() => remove(page)}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
            <p className="muted small">{t.count(pages.length)}</p>
          </>
        )}
      </section>

      <div className="upload-actions">
        <button
          type="submit"
          className="button button-primary"
          disabled={pages.length === 0 || preparing || (start.kind === 'add' && !topicId)}
        >
          <span aria-hidden="true">✨ </span>
          {t.start}
        </button>
        {pages.length === 0 && <p className="hint">{t.startHint}</p>}
        <button type="button" className="button button-quiet" onClick={onCancel}>
          {t.cancel}
        </button>
      </div>
    </form>
  )
}

/** "Seite 1", "Seite 2", "PDF 1": photos count as pages, PDFs on their own. */
function labelPages(pages: Page[]) {
  let page = 0
  let pdf = 0
  return pages.map((p) => ({ page: p, label: p.kind === 'pdf' ? t.pdf(++pdf) : t.page(++page) }))
}

const TICK_MS = 500

function Working({ step, title }: { step?: UploadStep; title: string }) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setElapsed((ms) => ms + TICK_MS), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  const percent = Math.round(progressOf(step, elapsed))
  return (
    <section className="card upload upload-working" aria-labelledby="upload-working-title" aria-busy="true">
      <p className="upload-emoji upload-emoji-busy" aria-hidden="true">
        🧠
      </p>
      <h1 id="upload-working-title">{title}</h1>
      <div
        className="upload-bar"
        role="progressbar"
        aria-label={t.progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span className="upload-bar-fill" style={{ width: `${percent}%` }} />
      </div>
      <p className="upload-step" role="status">
        {stepText(step)}
      </p>
      <p className="muted small">{t.workingHint}</p>
    </section>
  )
}
