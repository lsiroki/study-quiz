import type { GoalProgress } from '../../rewards/goal'
import { de } from '../i18n/de'

/** The reward goal the parent set ("25 ⭐ = Kinoabend") with its progress bar. */
export function GoalCard({ progress }: { progress: GoalProgress }) {
  const { goal, earned, missing, ratio, reached } = progress
  const percent = Math.round(ratio * 100)
  return (
    <section className={`card goal${reached ? ' goal-reached' : ''}`} aria-labelledby="goal-label">
      <p id="goal-label" className="eyebrow">
        {de.rewards.goalLabel}
      </p>
      <h2 className="goal-title">
        <span aria-hidden="true">🎁 </span>
        {goal.title}
      </h2>
      <div className="goal-row">
        <div
          className="goal-bar"
          role="progressbar"
          aria-label={de.rewards.goalBar(goal.title)}
          aria-valuemin={0}
          aria-valuemax={goal.stars}
          aria-valuenow={Math.min(earned, goal.stars)}
        >
          <span className="goal-fill" style={{ width: `${percent}%` }} />
        </div>
        <span className="goal-text">{de.rewards.goalProgress(earned, goal.stars)}</span>
      </div>
      <p className={reached ? 'goal-note goal-note-reached' : 'goal-note muted'}>
        {reached ? `🎉 ${de.rewards.goalReachedShort}` : de.rewards.goalMissing(missing)}
      </p>
    </section>
  )
}
