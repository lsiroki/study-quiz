import type { Topic } from '../../storage/Store'
import { de } from '../i18n/de'

const t = de.upload

/** A topic's saved material still waits for its questions: a note with "Fragen jetzt erzeugen". */
export function PendingNote({ topic, onStart }: { topic: Topic; onStart: () => void }) {
  return (
    <div className="pending-note" role="group" aria-label={t.pendingTitle}>
      <p className="pending-title">
        <span aria-hidden="true">⏳ </span>
        {t.pendingTitle}
      </p>
      <p className="muted small">{t.pendingText}</p>
      <button type="button" className="button button-small" aria-label={t.pendingTitleFor(topic.title)} onClick={onStart}>
        {t.pendingStart}
      </button>
    </div>
  )
}
