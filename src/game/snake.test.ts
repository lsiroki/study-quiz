import { describe, expect, it } from 'vitest'
import { seededRandom } from '../quiz/random'
import { computerMove, computerRests } from './computer'
import {
  newGame,
  RESPAWN_TICKS,
  SNAKE_IDS,
  size,
  START_LENGTH,
  step,
  leader,
  type Cell,
  type Dir,
  type GameState,
  type Snake,
  type SnakeId,
} from './snake'

const random = seededRandom(1)

/** A row of cells from the head going against `dir`. */
function line(head: Cell, dir: Dir, length: number): Cell[] {
  const back = { up: { x: 0, y: 1 }, down: { x: 0, y: -1 }, left: { x: 1, y: 0 }, right: { x: -1, y: 0 } }[dir]
  return Array.from({ length }, (_, i) => ({ x: head.x + back.x * i, y: head.y + back.y * i }))
}

function snake(id: SnakeId, body: Cell[], dir: Dir, over: Partial<Snake> = {}): Snake {
  return { id, body, dir, grow: 0, respawnIn: 0, respawnLength: START_LENGTH, longest: body.length, ...over }
}

/** A 20×20 game with the given snakes and apples (no apples are added when `apples` has three). */
function game(child: Snake, computer: Snake, apples: Cell[] = []): GameState {
  return { width: 20, height: 20, snakes: { child, computer }, apples, tick: 0, events: [] }
}

const far = (): Snake => snake('computer', line({ x: 15, y: 2 }, 'left', 4), 'left')

describe('newGame', () => {
  it('puts both snakes at home with three apples on free cells', () => {
    const state = newGame(seededRandom(3))
    expect(state.snakes.child.body).toHaveLength(START_LENGTH)
    expect(state.snakes.computer.body).toHaveLength(START_LENGTH)
    expect(state.snakes.child.dir).toBe('right')
    expect(state.snakes.computer.dir).toBe('left')
    expect(state.apples).toHaveLength(3)
    const bodies = SNAKE_IDS.flatMap((id) => state.snakes[id].body)
    for (const apple of state.apples) expect(bodies.some((c) => c.x === apple.x && c.y === apple.y)).toBe(false)
  })
})

describe('step', () => {
  it('moves each snake a cell and ignores a turn back into its neck', () => {
    const state = game(snake('child', line({ x: 5, y: 10 }, 'right', 4), 'right'), far())
    const next = step(state, { child: 'left' }, random)
    expect(next.snakes.child.body[0]).toEqual({ x: 6, y: 10 })
    expect(next.snakes.child.body).toHaveLength(4)
    expect(next.snakes.computer.body[0]).toEqual({ x: 14, y: 2 })
    expect(step(state, { child: 'up' }, random).snakes.child.body[0]).toEqual({ x: 5, y: 9 })
  })

  it('grows by one for an apple and puts a new apple down', () => {
    const state = game(snake('child', line({ x: 5, y: 10 }, 'right', 4), 'right'), far(), [{ x: 6, y: 10 }])
    const ate = step(state, {}, random)
    expect(ate.events).toContainEqual({ kind: 'apple', snake: 'child' })
    expect(ate.apples).toHaveLength(3)
    expect(ate.apples).not.toContainEqual({ x: 6, y: 10 })
    expect(size(ate.snakes.child)).toBe(5)
    const grown = step(ate, {}, random)
    expect(grown.snakes.child.body).toHaveLength(5)
  })

  it('crashes into a wall, waits and comes back at half its length (at least the start length)', () => {
    const state = game(snake('child', line({ x: 19, y: 10 }, 'right', 12), 'right'), far())
    let next = step(state, {}, random)
    expect(next.events).toContainEqual({ kind: 'crash', snake: 'child' })
    expect(next.snakes.child.body).toEqual([])
    expect(size(next.snakes.child)).toBe(6)
    for (let i = 1; i < RESPAWN_TICKS; i++) {
      next = step(next, {}, random)
      expect(next.snakes.child.body).toEqual([])
    }
    next = step(next, {}, random)
    expect(next.snakes.child.body.length).toBeGreaterThan(0)
    expect(size(next.snakes.child)).toBe(6)

    const short = step(game(snake('child', line({ x: 0, y: 5 }, 'left', 4), 'left'), far()), {}, random)
    expect(size(short.snakes.child)).toBe(START_LENGTH)
  })

  it('crashes into its own body but may follow its own tail', () => {
    // A 2×2 loop: the head turns into the cell the tail leaves.
    const loop = [
      { x: 5, y: 5 },
      { x: 5, y: 6 },
      { x: 6, y: 6 },
      { x: 6, y: 5 },
    ]
    const follow = step(game(snake('child', loop, 'up'), far()), { child: 'right' }, random)
    expect(follow.snakes.child.body[0]).toEqual({ x: 6, y: 5 })

    const body = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }, { x: 7, y: 5 }]
    const crash = step(game(snake('child', body, 'up'), far()), { child: 'right' }, random)
    expect(crash.events).toContainEqual({ kind: 'crash', snake: 'child' })
  })

  it('bites the other snake: cuts its body there and grows by the piece', () => {
    // The computer runs up the column x = 8; the child's head comes from the left into its middle.
    const computer = snake('computer', line({ x: 8, y: 4 }, 'up', 8), 'up') // y 4..11
    const child = snake('child', line({ x: 7, y: 8 }, 'right', 4), 'right')
    const next = step(game(child, computer), {}, random)
    // After the move the computer covers y 3..10; the bite at y 8 is its sixth cell.
    expect(next.events).toContainEqual({ kind: 'bite', by: 'child', of: 'computer', pieces: 3 })
    expect(next.snakes.computer.body).toHaveLength(5)
    expect(next.snakes.computer.body.at(-1)).toEqual({ x: 8, y: 7 })
    expect(next.snakes.child.body[0]).toEqual({ x: 8, y: 8 })
    expect(size(next.snakes.child)).toBe(7)
  })

  it('eats the whole snake when it bites right behind the head', () => {
    const computer = snake('computer', line({ x: 8, y: 6 }, 'up', 6), 'up')
    // After the move the computer's neck is at y 6.
    const child = snake('child', line({ x: 7, y: 6 }, 'right', 4), 'right')
    const next = step(game(child, computer), {}, random)
    expect(next.events).toContainEqual({ kind: 'eaten', by: 'child', of: 'computer' })
    expect(next.snakes.computer.body).toEqual([])
    expect(size(next.snakes.computer)).toBe(START_LENGTH)
  })

  it('head-on: the longer snake eats the shorter, equal ones both crash', () => {
    const child = snake('child', line({ x: 8, y: 10 }, 'right', 8), 'right')
    const computer = snake('computer', line({ x: 10, y: 10 }, 'left', 4), 'left')
    const next = step(game(child, computer), {}, random)
    expect(next.events).toContainEqual({ kind: 'eaten', by: 'child', of: 'computer' })
    expect(next.snakes.computer.body).toEqual([])
    expect(size(next.snakes.child)).toBe(10)

    // Heads next to each other swap places: that is head-on too.
    const swap = step(game(child, snake('computer', line({ x: 9, y: 10 }, 'left', 4), 'left')), {}, random)
    expect(swap.events).toContainEqual({ kind: 'eaten', by: 'child', of: 'computer' })

    const even = step(game(snake('child', line({ x: 5, y: 10 }, 'right', 6), 'right'), snake('computer', line({ x: 7, y: 10 }, 'left', 6), 'left')), {}, random)
    expect(even.events).toContainEqual({ kind: 'crash', snake: 'child' })
    expect(even.events).toContainEqual({ kind: 'crash', snake: 'computer' })
  })

  it('leaves a resting snake where it is; running into its head is head-on, into its tail a bite', () => {
    const computer = snake('computer', line({ x: 10, y: 10 }, 'left', 4), 'left') // x 10..13
    const resting = step(game(snake('child', line({ x: 5, y: 2 }, 'right', 4), 'right'), computer), {}, random, ['computer'])
    expect(resting.snakes.computer.body).toEqual(computer.body)
    expect(resting.snakes.child.body[0]).toEqual({ x: 6, y: 2 })

    const headOn = step(game(snake('child', line({ x: 9, y: 10 }, 'right', 8), 'right'), computer), {}, random, ['computer'])
    expect(headOn.events).toContainEqual({ kind: 'eaten', by: 'child', of: 'computer' })

    const tail = step(game(snake('child', line({ x: 13, y: 11 }, 'up', 4), 'up'), computer), {}, random, ['computer'])
    expect(tail.events).toContainEqual({ kind: 'bite', by: 'child', of: 'computer', pieces: 1 })
    expect(tail.snakes.computer.body).toHaveLength(3)
  })

  it('names the snake that has been longer at its longest the leader', () => {
    const state = game(snake('child', line({ x: 5, y: 10 }, 'right', 6), 'right'), far())
    expect(leader(state)).toBe('child')
    expect(leader(game(snake('child', line({ x: 5, y: 10 }, 'right', 4), 'right'), far()))).toBe('draw')
    // Shorter now, but it was longer before.
    const shrunk = game(snake('child', line({ x: 5, y: 10 }, 'right', 4), 'right', { longest: 9 }), snake('computer', line({ x: 15, y: 2 }, 'left', 7), 'left'))
    expect(leader(shrunk)).toBe('child')
  })

  it('keeps the longest length through a crash and a bite', () => {
    // Twelve long into the wall: back at six, still counted as twelve.
    let state = step(game(snake('child', line({ x: 19, y: 10 }, 'right', 12), 'right'), far()), {}, random)
    expect(size(state.snakes.child)).toBe(6)
    expect(state.snakes.child.longest).toBe(12)
    for (let i = 0; i < RESPAWN_TICKS; i++) state = step(state, {}, random)
    expect(state.snakes.child.longest).toBe(12)

    // Bitten: the computer's record goes up by the pieces, the child's stays.
    const child = snake('child', line({ x: 10, y: 10 }, 'right', 8), 'right')
    const computer = snake('computer', line({ x: 7, y: 9 }, 'down', 4), 'down')
    const bitten = step(game(child, computer), {}, random)
    expect(bitten.events).toContainEqual({ kind: 'bite', by: 'computer', of: 'child', pieces: 4 })
    expect(bitten.snakes.child.longest).toBe(8)
    expect(bitten.snakes.child.body).toHaveLength(4)
    expect(bitten.snakes.computer.longest).toBe(8)
  })

  it('counts an apple towards the record right away', () => {
    const state = game(snake('child', line({ x: 5, y: 10 }, 'right', 4), 'right'), far(), [{ x: 6, y: 10 }])
    expect(step(state, {}, random).snakes.child.longest).toBe(5)
  })

  it('keeps both snakes on the grid and apart through a long game', () => {
    const rnd = seededRandom(42)
    let state = newGame(rnd)
    const dirs: Dir[] = ['up', 'right', 'down', 'left']
    for (let i = 0; i < 3000; i++) {
      const child = i % 7 === 0 ? dirs[Math.floor(rnd() * 4)] : undefined
      const rests = computerRests(state.tick)
      state = step(state, { child, computer: rests ? undefined : computerMove(state, rnd) }, rnd, rests ? ['computer'] : [])
      const cells = SNAKE_IDS.flatMap((id) => state.snakes[id].body)
      const keys = new Set(cells.map((c) => `${c.x},${c.y}`))
      expect(keys.size).toBe(cells.length)
      for (const c of cells) expect(c.x >= 0 && c.y >= 0 && c.x < 20 && c.y < 20).toBe(true)
      expect(state.apples.every((a) => !keys.has(`${a.x},${a.y}`))).toBe(true)
    }
  })
})
