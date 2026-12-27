import { useEffect, useRef } from 'react'
import type { GoalProgress } from '../../rewards/goal'
import { de } from '../i18n/de'

const CONFETTI = ['#ffb703', '#4f5bd5', '#1b7f4b', '#e5383b', '#8e5bd5', '#00a6d6']

/** Over the result screen when a quiz reached the reward goal: confetti and the goal, once. */
export function Celebration({ goal, onClose }: { goal: GoalProgress; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => button.current?.focus(), [])
  return (
    <div className="celebration" role="dialog" aria-modal="true" aria-labelledby="celebration-title">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 137) % 100}%`,
              background: CONFETTI[i % CONFETTI.length],
              animationDelay: `${(i % 12) * 0.15}s`,
              animationDuration: `${2.4 + (i % 5) * 0.4}s`,
            }}
          />
        ))}
      </div>
      <div className="celebration-card">
        <p className="celebration-icon" aria-hidden="true">
          🎉
        </p>
        <h2 id="celebration-title">{de.rewards.celebrationTitle}</h2>
        <p className="celebration-text">{de.rewards.celebrationText(goal.goal.stars, goal.goal.title)}</p>
        <p className="muted">{de.rewards.celebrationHint}</p>
        <button ref={button} type="button" className="button button-primary" onClick={onClose}>
          {de.rewards.celebrationClose}
        </button>
      </div>
    </div>
  )
}
