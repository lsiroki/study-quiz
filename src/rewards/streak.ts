import { addDays, type Day } from '../quiz/day'

/**
 * The daily streak (D-22): a day counts when the child finished at least one quiz on it. The
 * current streak runs up to today, or up to yesterday while today has no quiz yet, so it does not
 * drop to 0 in the morning before the day's first quiz.
 */
export interface Streak {
  /** Days in a row up to today (or yesterday); 0 once a whole day was missed. */
  current: number
  /** The longest run of days in a row so far. */
  longest: number
  playedToday: boolean
}

export function streak(days: Iterable<Day>, today: Day): Streak {
  const played = new Set(days)
  const playedToday = played.has(today)
  let current = 0
  for (let day = playedToday ? today : addDays(today, -1); played.has(day); day = addDays(day, -1)) current++

  let longest = 0
  for (const day of played) {
    if (played.has(addDays(day, -1))) continue // not the start of a run
    let length = 0
    for (let next = day; played.has(next); next = addDays(next, 1)) length++
    longest = Math.max(longest, length)
  }
  return { current, longest, playedToday }
}
