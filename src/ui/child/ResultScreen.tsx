import { useState } from 'react'
import { scoreRatio } from '../../quiz/rounds'
import { playSeconds } from '../../rewards/playTime'
import type { QuizRewards } from '../../rewards/rewards'
import { de } from '../i18n/de'
import { BadgeTile } from './BadgeShelf'
import { Celebration } from './Celebration'
import { GoalCard } from './GoalCard'
import type { DailyQuizSpec, QuizResult } from './quizSession'
import { Stars } from './Stars'

/**
 * After a quiz: the score and its stars, new badges, the reward goal (with a celebration when the
 * quiz reached it), the questions that come back, and the next round if there is one.
 */
export function ResultScreen({
  result,
  rewards,
  next,
  played = false,
  onNext,
  onPlay,
  onHome,
}: {
  result: QuizResult
  /** What the quiz brought; missing when the rewards could not be loaded. */
  rewards?: QuizRewards
  /** The topic's next round today, when there is one. */
  next?: DailyQuizSpec
  /** The snake game this quiz earned was played already. */
  played?: boolean
  onNext: () => void
  /** Starts the snake game for the play time the quiz's stars earned (D-26). */
  onPlay: (seconds: number) => void
  onHome: () => void
}) {
  const { quiz, asked, correct, missed } = result
  const ratio = scoreRatio(result)
  // Back from the game, the celebration was seen already.
  const [celebrating, setCelebrating] = useState(rewards?.goalReached === true && !played)
  const seconds = playSeconds(result.stars)
  const minutes = Math.round(seconds / 60)
  const goal = rewards?.summary.goal
  const badges = rewards?.newBadges ?? []
  return (
    <div className="result">
      <section className="card result-card">
        <p className="eyebrow">{quiz.kind === 'daily' ? quiz.title : de.quiz.mixedTitle}</p>
        <h1>{quiz.kind === 'daily' ? de.result.roundDone(quiz.round) : de.result.mixedDone}</h1>
        <Stars stars={result.stars} />
        <p className="result-score">{de.result.score(correct, asked)}</p>
        <p className="result-praise">{de.result.praise(ratio)}</p>
        <p className={result.stars > 0 ? 'result-stars' : 'result-stars muted'}>
          {result.stars > 0 ? de.rewards.starsEarned(result.stars) : de.rewards.noStars}
        </p>
        {rewards?.streakExtended && <p className="result-streak">{de.rewards.streakDay(rewards.summary.streak.current)}</p>}
      </section>

      {seconds > 0 && !played && (
        <section className="card game-card" aria-labelledby="game-card-title">
          <h2 id="game-card-title" className="section-title">
            {de.game.rewardTitle}
          </h2>
          <p>{de.game.rewardText(de.game.minutes(minutes))}</p>
          <button type="button" className="button button-primary button-game" onClick={() => onPlay(seconds)}>
            {de.game.play(minutes)}
          </button>
        </section>
      )}
      {played && <p className="game-played">{de.game.played}</p>}
      {seconds === 0 && <p className="game-played muted">{de.game.noStars}</p>}

      {badges.length > 0 && (
        <section className="card new-badges" aria-labelledby="new-badges-label">
          <h2 id="new-badges-label" className="section-title">
            {badges.length === 1 ? de.rewards.newBadge : de.rewards.newBadges}
          </h2>
          <ul className="badges">
            {badges.map((badge) => (
              <BadgeTile key={badge.id} badge={badge} earnedAt={badge.earnedAt} />
            ))}
          </ul>
        </section>
      )}

      {goal && <GoalCard progress={goal} />}

      {missed.length > 0 && (
        <section className="card">
          <h2 className="result-missed-title">{de.result.missedTitle}</h2>
          <ul className="result-missed">
            {missed.map((item) => (
              <li key={`${item.topicId}/${item.question.id}`}>{item.question.prompt}</li>
            ))}
          </ul>
        </section>
      )}

      {result.saveFailed && (
        <p className="error" role="alert">
          {de.quiz.saveFailed}
        </p>
      )}

      <div className="result-actions">
        {next ? (
          <button type="button" className="button button-primary" onClick={onNext}>
            {de.result.nextRound(next.round, next.of, next.items.length)}
          </button>
        ) : (
          quiz.kind === 'daily' && <p className="muted">{de.result.doneToday}</p>
        )}
        <button type="button" className={next ? 'button button-secondary' : 'button button-primary'} onClick={onHome}>
          {de.result.home}
        </button>
      </div>

      {celebrating && goal && <Celebration goal={goal} onClose={() => setCelebrating(false)} />}
    </div>
  )
}
