import { addDays } from '../quiz/day'

/**
 * For trying what happens a week later without waiting a week (the simulated Google's "Eine Woche
 * vorspulen", development only): every day ("2026-12-28") and timestamp ("2026-12-28T14:31:05Z")
 * in a JSON file moves by `days`, as if that much time had passed since. Other strings (ids such
 * as "2026-12-28-143105", names) and keys stay as they are.
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

export function shiftDates(value: unknown, days: number): unknown {
  if (typeof value === 'string') {
    if (DAY.test(value)) return addDays(value, days)
    if (STAMP.test(value)) {
      const time = Date.parse(value)
      return Number.isNaN(time) ? value : new Date(time + days * 86_400_000).toISOString()
    }
    return value
  }
  if (Array.isArray(value)) return value.map((item) => shiftDates(item, days))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shiftDates(item, days)]))
  }
  return value
}
