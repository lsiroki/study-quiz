import type { Random } from '../quiz/random'

/**
 * The snake game played as a reward after a quiz (D-26): pure logic without I/O. Two snakes on one
 * grid, the child's and the computer's, move one cell per tick. Apples make a snake grow; a snake
 * whose head bites into the other's body cuts that piece off and grows by it; meeting head-on,
 * the longer snake eats the shorter. A snake that runs into a wall or itself crashes, waits a
 * moment and comes back at half its length, so nobody is out before the time is up. The score is
 * the longest a snake has been during the game, so a crash or a bite near the end costs no win.
 */

export type Dir = 'up' | 'down' | 'left' | 'right'
export type SnakeId = 'child' | 'computer'
export const SNAKE_IDS: readonly SnakeId[] = ['child', 'computer']

export interface Cell {
  x: number
  y: number
}

export interface Snake {
  id: SnakeId
  /** Head first; empty while the snake waits to come back. */
  body: Cell[]
  dir: Dir
  /** Segments still to add, one per tick. */
  grow: number
  /** Ticks until the snake comes back; 0 while it is on the field. */
  respawnIn: number
  /** The length it comes back with. */
  respawnLength: number
  /** The longest it has been so far in this game: the score that decides who wins (D-26). */
  longest: number
}

export type GameEvent =
  | { kind: 'apple'; snake: SnakeId }
  | { kind: 'bite'; by: SnakeId; of: SnakeId; pieces: number }
  | { kind: 'crash'; snake: SnakeId }
  | { kind: 'eaten'; by: SnakeId; of: SnakeId }

export interface GameState {
  width: number
  height: number
  snakes: Record<SnakeId, Snake>
  apples: Cell[]
  tick: number
  /** What happened in the last step, for sounds and effects. */
  events: GameEvent[]
}

export const GRID_SIZE = 20
export const START_LENGTH = 4
export const APPLE_COUNT = 3
/** About 1.5 seconds at the screen's pace. */
export const RESPAWN_TICKS = 10

const STEP: Record<Dir, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' }

export const DIRS: readonly Dir[] = ['up', 'right', 'down', 'left']

export const move = (cell: Cell, dir: Dir): Cell => ({ x: cell.x + STEP[dir].x, y: cell.y + STEP[dir].y })

export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y

export const isOpposite = (a: Dir, b: Dir) => OPPOSITE[a] === b

export const inside = (state: Pick<GameState, 'width' | 'height'>, cell: Cell) =>
  cell.x >= 0 && cell.y >= 0 && cell.x < state.width && cell.y < state.height

export const other = (id: SnakeId): SnakeId => (id === 'child' ? 'computer' : 'child')

/** A snake's length for the score: with the segments still to grow, or the length it comes back with. */
export function size(snake: Snake): number {
  return snake.body.length > 0 ? snake.body.length + snake.grow : snake.respawnLength
}

/** The direction a snake may take: a turn back into its own neck is ignored. */
export function turn(snake: Snake, wanted: Dir | undefined): Dir {
  if (!wanted || (snake.body.length > 1 && isOpposite(snake.dir, wanted))) return snake.dir
  return wanted
}

/** The cells a snake will cover after its next move, without the new head: its tail leaves unless it grows. */
export function bodyAfterMove(snake: Snake): Cell[] {
  return snake.grow > 0 ? snake.body : snake.body.slice(0, -1)
}

const key = (cell: Cell) => cell.y * 1000 + cell.x

function occupied(state: GameState): Set<number> {
  const cells = new Set<number>()
  for (const id of SNAKE_IDS) for (const cell of state.snakes[id].body) cells.add(key(cell))
  return cells
}

/** The child starts bottom left heading right, the computer top right heading left. */
function home(state: Pick<GameState, 'width' | 'height'>, id: SnakeId, length: number): { body: Cell[]; dir: Dir } {
  const len = Math.min(length, Math.floor(state.width / 2) - 2)
  if (id === 'child') {
    const y = state.height - 4
    return { body: Array.from({ length: len }, (_, i) => ({ x: 2 + len - 1 - i, y })), dir: 'right' }
  }
  const y = 3
  return { body: Array.from({ length: len }, (_, i) => ({ x: state.width - 3 - len + 1 + i, y })), dir: 'left' }
}

/**
 * Where a snake can come back: a straight, free row of cells with free room ahead of its head and
 * away from the other snake's head. Its home first, then any row. Undefined when there is none.
 */
function spawnPlace(state: GameState, id: SnakeId, length: number, random: Random): { body: Cell[]; dir: Dir } | undefined {
  const taken = occupied(state)
  for (const apple of state.apples) taken.add(key(apple))
  const rival = state.snakes[other(id)].body[0]
  const fits = (body: Cell[], dir: Dir) => {
    const ahead = [1, 2, 3].map((n) => ({ x: body[0]!.x + STEP[dir].x * n, y: body[0]!.y + STEP[dir].y * n }))
    return [...body, ...ahead].every(
      (cell) =>
        inside(state, cell) &&
        !taken.has(key(cell)) &&
        (!rival || Math.abs(cell.x - rival.x) + Math.abs(cell.y - rival.y) > 3),
    )
  }
  const start = home(state, id, length)
  if (fits(start.body, start.dir)) return start
  const len = start.body.length
  const rows = Array.from({ length: state.height }, (_, y) => y)
  const offset = Math.floor(random() * state.height)
  for (let r = 0; r < rows.length; r++) {
    const y = rows[(r + offset) % rows.length]!
    for (let x = 0; x + len - 1 < state.width; x++) {
      // Heading right from the left half, left from the right half: room ahead either way.
      const dir: Dir = x < state.width / 2 ? 'right' : 'left'
      const body = Array.from({ length: len }, (_, i) => ({ x: dir === 'right' ? x + len - 1 - i : x + i, y }))
      if (fits(body, dir)) return { body, dir }
    }
  }
  return undefined
}

function addApples(state: GameState, random: Random): Cell[] {
  const apples = [...state.apples]
  const taken = occupied(state)
  for (const apple of apples) taken.add(key(apple))
  const free: Cell[] = []
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) if (!taken.has(key({ x, y }))) free.push({ x, y })
  }
  while (apples.length < APPLE_COUNT && free.length > 0) {
    const [apple] = free.splice(Math.floor(random() * free.length), 1)
    apples.push(apple!)
  }
  return apples
}

export function newGame(random: Random, width = GRID_SIZE, height = GRID_SIZE): GameState {
  const grid = { width, height }
  const snake = (id: SnakeId): Snake => ({ id, ...home(grid, id, START_LENGTH), grow: 0, respawnIn: 0, respawnLength: START_LENGTH, longest: START_LENGTH })
  const state: GameState = {
    ...grid,
    snakes: { child: snake('child'), computer: snake('computer') },
    apples: [],
    tick: 0,
    events: [],
  }
  return { ...state, apples: addApples(state, random) }
}

function crashed(snake: Snake, length: number): Snake {
  return { ...snake, body: [], grow: 0, respawnIn: RESPAWN_TICKS, respawnLength: Math.max(START_LENGTH, length) }
}

/**
 * One tick: each snake on the field turns as asked (a turn back is ignored) and moves one cell,
 * except those `resting` this tick (the computer's is a little slower than the child's, D-26).
 * Collisions are judged on where both snakes are after the move, so a snake may follow its own or
 * the other's tail into the cell it leaves.
 */
export function step(
  state: GameState,
  wanted: Partial<Record<SnakeId, Dir>>,
  random: Random,
  resting: readonly SnakeId[] = [],
): GameState {
  const events: GameEvent[] = []
  const snakes = { ...state.snakes }
  const onField = SNAKE_IDS.filter((id) => snakes[id].body.length > 0)
  const moving = onField.filter((id) => !resting.includes(id))
  const dirs = {} as Record<SnakeId, Dir>
  const heads = {} as Record<SnakeId, Cell>
  const after = {} as Record<SnakeId, Cell[]> // where each snake on the field is after the move, head first
  for (const id of onField) {
    const snake = snakes[id]
    if (moving.includes(id)) {
      dirs[id] = turn(snake, wanted[id])
      heads[id] = move(snake.body[0]!, dirs[id])
      after[id] = [heads[id], ...bodyAfterMove(snake)]
    } else {
      dirs[id] = snake.dir
      heads[id] = snake.body[0]!
      after[id] = snake.body
    }
  }

  const out = new Map<SnakeId, number>() // the length each crashed or eaten snake comes back with
  const growBy: Record<SnakeId, number> = { child: 0, computer: 0 }

  // Head-on: both heads in one cell, or the two heads swapping places.
  if (onField.length === 2 && moving.length > 0) {
    const [a, b] = onField as [SnakeId, SnakeId]
    const meet =
      sameCell(heads[a], heads[b]) ||
      (moving.length === 2 && sameCell(heads[a], snakes[b].body[0]!) && sameCell(heads[b], snakes[a].body[0]!))
    if (meet) {
      const [sa, sb] = [size(snakes[a]), size(snakes[b])]
      if (sa === sb) {
        out.set(a, Math.floor(sa / 2))
        out.set(b, Math.floor(sb / 2))
        events.push({ kind: 'crash', snake: a }, { kind: 'crash', snake: b })
      } else {
        const [winner, loser] = sa > sb ? [a, b] : [b, a]
        out.set(loser, START_LENGTH)
        growBy[winner] += Math.floor(size(snakes[loser]) / 2)
        events.push({ kind: 'eaten', by: winner, of: loser })
      }
    }
  }

  // Walls and its own body.
  for (const id of moving) {
    if (out.has(id)) continue
    const head = heads[id]
    if (!inside(state, head) || after[id].some((cell, i) => i > 0 && sameCell(cell, head))) {
      out.set(id, Math.floor(size(snakes[id]) / 2))
      events.push({ kind: 'crash', snake: id })
    }
  }

  // Bites: a head in the other's body (after its move) cuts the rest of that body off.
  const cuts = new Map<SnakeId, number>() // the snake bitten, and where its body is cut
  for (const id of moving) {
    const rival = other(id)
    if (out.has(id) || out.has(rival) || !onField.includes(rival)) continue
    const rivalBody = after[rival]
    const at = rivalBody.findIndex((cell, i) => i > 0 && sameCell(cell, heads[id]))
    if (at < 0) continue
    const pieces = rivalBody.length - at
    growBy[id] += pieces
    events.push({ kind: 'bite', by: id, of: rival, pieces })
    if (at < 2) {
      // Bitten right behind the head: nothing worth keeping is left.
      out.set(rival, START_LENGTH)
      events.push({ kind: 'eaten', by: id, of: rival })
    } else {
      cuts.set(rival, at)
    }
  }

  for (const id of onField) {
    const snake = snakes[id]
    const back = out.get(id)
    if (back !== undefined) {
      snakes[id] = crashed(snake, back)
      continue
    }
    const cut = cuts.get(id)
    const body = cut !== undefined ? after[id].slice(0, cut) : after[id]
    const grow = (moving.includes(id) ? Math.max(0, snake.grow - 1) : snake.grow) + growBy[id]
    snakes[id] = { ...snake, body, dir: dirs[id], grow }
  }

  // Apples.
  let apples = state.apples
  for (const id of moving) {
    const head = snakes[id].body[0]
    if (!head) continue
    const eaten = apples.find((apple) => sameCell(apple, head))
    if (!eaten) continue
    apples = apples.filter((apple) => apple !== eaten)
    snakes[id] = { ...snakes[id], grow: snakes[id].grow + 1 }
    events.push({ kind: 'apple', snake: id })
  }

  let next: GameState = { ...state, snakes, apples, tick: state.tick + 1, events }

  // Snakes waiting to come back (not the ones that just went out).
  for (const id of SNAKE_IDS) {
    const snake = next.snakes[id]
    if (snake.body.length > 0 || out.has(id)) continue
    if (snake.respawnIn > 1) {
      next = { ...next, snakes: { ...next.snakes, [id]: { ...snake, respawnIn: snake.respawnIn - 1 } } }
      continue
    }
    const place = spawnPlace(next, id, snake.respawnLength, random)
    if (!place) continue // try again next tick
    next = {
      ...next,
      snakes: { ...next.snakes, [id]: { ...snake, ...place, grow: snake.respawnLength - place.body.length, respawnIn: 0 } },
    }
  }

  // Each snake's record, with the segments it is still to grow.
  const recorded = { ...next.snakes }
  for (const id of SNAKE_IDS) {
    const snake = recorded[id]
    if (size(snake) > snake.longest) recorded[id] = { ...snake, longest: size(snake) }
  }

  return { ...next, snakes: recorded, apples: addApples(next, random) }
}

export type Outcome = 'child' | 'computer' | 'draw'

/** Who is ahead: the snake that has been the longer at its longest. */
export function leader(state: GameState): Outcome {
  const child = state.snakes.child.longest
  const computer = state.snakes.computer.longest
  return child > computer ? 'child' : computer > child ? 'computer' : 'draw'
}
