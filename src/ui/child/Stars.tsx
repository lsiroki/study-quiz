import { MAX_STARS } from '../../rewards/stars'
import { de } from '../i18n/de'

/** A quiz's stars: three star slots, as many filled as it earned, popping in one after the other. */
export function Stars({ stars }: { stars: number }) {
  return (
    <div className="stars" role="img" aria-label={de.rewards.quizStars(stars, MAX_STARS)}>
      {Array.from({ length: MAX_STARS }, (_, i) => (
        <span
          key={i}
          className={i < stars ? 'star star-on' : 'star'}
          style={{ animationDelay: `${0.25 + i * 0.25}s` }}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </div>
  )
}
