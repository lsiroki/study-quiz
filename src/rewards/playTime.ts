/**
 * Play time for the snake game after a quiz (D-26): one minute per star the quiz earned, on top of
 * the stars (they still count for the goal and badges). No stars, no game.
 */
export const SECONDS_PER_STAR = 60

export function playSeconds(stars: number): number {
  return Math.max(0, Math.floor(stars)) * SECONDS_PER_STAR
}
