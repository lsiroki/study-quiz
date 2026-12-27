import { BADGE_KINDS, type Badge, type BadgeKind, type EarnedBadge } from '../../rewards/badges'
import { de } from '../i18n/de'

/** How a badge reads: its icon, name and what it was earned for (or how to earn it). */
function badgeText(badge: Pick<Badge, 'kind' | 'topicTitle'>, earned: boolean) {
  const { icon, name, how } = de.rewards.badge[badge.kind]
  const detail = badge.kind === 'topic-mastered' && earned && badge.topicTitle ? de.rewards.topicMastered(badge.topicTitle) : how
  return { icon, name, detail }
}

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })

/** One badge: in colour once earned, greyed out (with how to earn it) until then. */
export function BadgeTile({ badge, earnedAt }: { badge: Pick<Badge, 'kind' | 'topicTitle'>; earnedAt?: string }) {
  const { icon, name, detail } = badgeText(badge, earnedAt !== undefined)
  return (
    <li className={earnedAt ? 'badge badge-earned' : 'badge badge-locked'}>
      <span className="badge-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="badge-name">{name}</span>
      <span className="badge-detail">{detail}</span>
      <span className={earnedAt ? 'badge-when' : 'sr-only'}>
        {earnedAt ? de.rewards.earnedOn(formatDate(earnedAt)) : de.rewards.locked}
      </span>
    </li>
  )
}

/**
 * Every badge there is: the earned ones in colour, the others greyed out. "Thema gemeistert" has
 * one per mastered topic, and a greyed-out one while there is none.
 */
export function BadgeShelf({ badges }: { badges: readonly EarnedBadge[] }) {
  const of = (kind: BadgeKind) => badges.filter((badge) => badge.kind === kind)
  return (
    <section className="card shelf" aria-labelledby="shelf-label">
      <div className="shelf-head">
        <h2 id="shelf-label" className="section-title">
          {de.rewards.shelfTitle}
        </h2>
        <span className="muted">{de.rewards.shelfCount(badges.length)}</span>
      </div>
      <ul className="badges">
        {BADGE_KINDS.flatMap((kind) => {
          const earned = of(kind)
          if (earned.length === 0) return [<BadgeTile key={kind} badge={{ kind }} />]
          return earned.map((badge) => <BadgeTile key={badge.id} badge={badge} earnedAt={badge.earnedAt} />)
        })}
      </ul>
    </section>
  )
}
