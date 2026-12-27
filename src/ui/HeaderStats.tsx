import type { HeaderStatsValue } from './headerStatsContext'
import { de } from './i18n/de'

/** The child's stars and the current streak, in the app's header. */
export function HeaderStats({ stats }: { stats: HeaderStatsValue }) {
  return (
    <div className="header-stats">
      {/* Keyed by the value, so the count pops each time it changes. */}
      <span key={`s${stats.stars}`} className="header-stat header-stars" title={de.rewards.starsLabel(stats.stars)}>
        <span aria-hidden="true">⭐ </span>
        <span className="sr-only">{de.rewards.starsLabel(stats.stars)}</span>
        <span aria-hidden="true">{stats.stars}</span>
      </span>
      <span
        key={`d${stats.streak}`}
        className={`header-stat header-streak${stats.streak === 0 ? ' header-stat-off' : ''}`}
        title={de.rewards.streakLabel(stats.streak)}
      >
        <span aria-hidden="true">🔥 </span>
        <span className="sr-only">{de.rewards.streakLabel(stats.streak)}</span>
        <span aria-hidden="true">{stats.streak}</span>
      </span>
    </div>
  )
}
