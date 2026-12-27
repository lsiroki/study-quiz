import type { Mastery } from '../../quiz/mastery'
import { de } from '../i18n/de'

/** How far the child is with a topic: a bar from the Leitner boxes (D-17) and a percentage. */
export function MasteryBar({ mastery, topic }: { mastery: Mastery; topic: string }) {
  const percent = Math.round(mastery.level * 100)
  return (
    <div className="mastery">
      <div
        className="mastery-bar"
        role="progressbar"
        aria-label={de.mastery.label(topic)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span className="mastery-fill" style={{ width: `${percent}%` }} />
      </div>
      <span className="mastery-text">{de.mastery.percent(percent)}</span>
    </div>
  )
}
