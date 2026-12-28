import type { Random } from '../quiz/random'
import { bodyAfterMove, DIRS, inside, isOpposite, move, size, type Cell, type Dir, type GameState } from './snake'

/**
 * The computer's snake (D-26): it heads for the nearest apple, keeps clear of walls and its own
 * body, avoids meeting a snake at least as long head-on, and does not turn into a pocket too small
 * for it, and does not cross just in front of the child's head, where it would be bitten (a child
 * who never steers would otherwise grow long on it, and the longest length is the score). It does
 * not hunt the child's snake; it bites only when the child is in its way. Now and
 * then it makes a harmless "mistake" (a safe but aimless turn), and it is a little slower, so a
 * child can beat it.
 */
export const COMPUTER_MISTAKES = 0.15

/** The computer's snake skips every fifth move: a little slower than the child's, so it can be outrun. */
export const COMPUTER_REST_EVERY = 5

export const computerRests = (tick: number) => tick % COMPUTER_REST_EVERY === COMPUTER_REST_EVERY - 1

const key = (cell: Cell) => cell.y * 1000 + cell.x

/** Steps from `from` to the nearest target, through cells not blocked; Infinity when none is reachable. */
function distance(state: GameState, from: Cell, targets: Set<number>, blocked: Set<number>): number {
  if (targets.has(key(from))) return 0
  const seen = new Set([key(from)])
  let frontier = [from]
  for (let steps = 1; frontier.length > 0; steps++) {
    const next: Cell[] = []
    for (const cell of frontier) {
      for (const dir of DIRS) {
        const n = move(cell, dir)
        const k = key(n)
        if (!inside(state, n) || seen.has(k) || blocked.has(k)) continue
        if (targets.has(k)) return steps
        seen.add(k)
        next.push(n)
      }
    }
    frontier = next
  }
  return Infinity
}

/** How many cells can be reached from `from` (up to `cap`). */
function room(state: GameState, from: Cell, blocked: Set<number>, cap: number): number {
  const seen = new Set([key(from)])
  const stack = [from]
  while (stack.length > 0 && seen.size < cap) {
    const cell = stack.pop()!
    for (const dir of DIRS) {
      const n = move(cell, dir)
      const k = key(n)
      if (!inside(state, n) || seen.has(k) || blocked.has(k)) continue
      seen.add(k)
      stack.push(n)
    }
  }
  return seen.size
}

/** The computer's next direction; undefined while its snake is off the field. */
export function computerMove(state: GameState, random: Random, mistakes = COMPUTER_MISTAKES): Dir | undefined {
  const me = state.snakes.computer
  const rival = state.snakes.child
  const head = me.body[0]
  if (!head) return undefined
  const mine = new Set(bodyAfterMove(me).map(key))

  // Cells where the child's head may be next, dangerous when the child is at least as long.
  const danger = new Set<number>()
  const rivalHead = rival.body[0]
  if (rivalHead && size(rival) >= size(me)) {
    danger.add(key(rivalHead))
    for (const dir of DIRS) danger.add(key(move(rivalHead, dir)))
  }

  const options = DIRS.filter((dir) => me.body.length < 2 || !isOpposite(me.dir, dir)).map((dir) => ({
    dir,
    cell: move(head, dir),
  }))
  const possible = options.filter(({ cell }) => inside(state, cell) && !mine.has(key(cell)))
  const safe = possible.filter(({ cell }) => !danger.has(key(cell)))
  if (safe.length === 0) return (possible[0] ?? options[0])?.dir ?? me.dir

  if (random() < mistakes) return safe[Math.floor(random() * safe.length)]!.dir

  // The cells right in front of the child's head: lying across them, the computer gets bitten.
  const ahead = new Set<number>()
  if (rivalHead) {
    let cell = rivalHead
    for (let n = 0; n < 4; n++) ahead.add(key((cell = move(cell, rival.dir))))
  }

  const apples = new Set(state.apples.map(key))
  const length = size(me)
  const scored = safe.map(({ dir, cell }) => {
    const blocked = new Set(mine)
    blocked.add(key(cell))
    const space = room(state, cell, blocked, length * 2 + 4)
    const dist = distance(state, cell, apples, mine)
    // A pocket smaller than the snake is a trap: avoid it unless every way is one.
    const score = (space <= length ? -1000 + space : 0) - (Number.isFinite(dist) ? dist : 50) + (dir === me.dir ? 0.1 : 0) - (ahead.has(key(cell)) ? 6 : 0)
    return { dir, score }
  })
  scored.sort((a, b) => b.score - a.score)
  return scored[0]!.dir
}
