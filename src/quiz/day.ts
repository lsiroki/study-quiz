/**
 * A calendar day in the child's local time, as `YYYY-MM-DD`. The quiz engine schedules by days,
 * not hours: a question due "tomorrow" is due all of tomorrow. Days compare as strings.
 */
export type Day = string

const pad = (n: number) => String(n).padStart(2, '0')

/** The local calendar day of a moment. */
export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The day `days` days after `day` (before, when negative). */
export function addDays(day: Day, days: number): Day {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  const moved = new Date(Date.UTC(year, month - 1, date + days))
  return `${moved.getUTCFullYear()}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`
}

/** How many days `later` is after `earlier` (negative when it is before). */
export function daysBetween(earlier: Day, later: Day): number {
  const utc = (day: Day) => {
    const [year, month, date] = day.split('-').map(Number) as [number, number, number]
    return Date.UTC(year, month - 1, date)
  }
  return Math.round((utc(later) - utc(earlier)) / 86_400_000)
}
