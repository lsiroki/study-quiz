/**
 * Randomness for picking and shuffling. Every function takes the random source as a parameter, so
 * tests (and anything that wants a repeatable order) pass `seededRandom(seed)`.
 */
export type Random = () => number

/** A small deterministic generator (mulberry32) returning numbers in [0, 1). */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A shuffled copy (Fisher–Yates). */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy
}

/**
 * A shuffled copy that is never in the original order (when the items allow it), for showing the
 * items of an ordering question or the right side of a matching question.
 */
export function scramble<T>(items: readonly T[], random: Random = Math.random): T[] {
  const distinct = new Set(items).size > 1
  if (!distinct) return [...items]
  let result = shuffle(items, random)
  while (result.every((item, i) => item === items[i])) result = shuffle(items, random)
  return result
}
