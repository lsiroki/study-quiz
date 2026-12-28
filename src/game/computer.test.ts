import { describe, expect, it } from 'vitest'
import { seededRandom } from '../quiz/random'
import { computerMove } from './computer'
import { leader, newGame, START_LENGTH, step, type Cell, type Dir, type GameState, type Snake } from './snake'

const line = (head: Cell, dx: number, length: number): Cell[] =>
  Array.from({ length }, (_, i) => ({ x: head.x - dx * i, y: head.y }))

function game(computer: Partial<Snake> & Pick<Snake, 'body' | 'dir'>, apples: Cell[], child?: Partial<Snake>): GameState {
  const base = { grow: 0, respawnIn: 0, respawnLength: START_LENGTH, longest: START_LENGTH }
  return {
    width: 20,
    height: 20,
    snakes: {
      child: { id: 'child', body: line({ x: 3, y: 18 }, 1, 4), dir: 'right', ...base, ...child },
      computer: { id: 'computer', ...base, ...computer },
    },
    apples,
    tick: 0,
    events: [],
  }
}

const never = 0 // no mistakes

describe('computerMove', () => {
  it('heads for the nearest apple', () => {
    const state = game({ body: line({ x: 10, y: 10 }, 1, 4), dir: 'right' }, [{ x: 10, y: 4 }])
    expect(computerMove(state, seededRandom(1), never)).toBe('up')
  })

  it('does not run into a wall', () => {
    const state = game({ body: line({ x: 19, y: 10 }, 1, 4), dir: 'right' }, [{ x: 19, y: 19 }])
    for (let seed = 0; seed < 20; seed++) expect(computerMove(state, seededRandom(seed))).not.toBe('right')
  })

  it('keeps away from the head of a snake at least as long', () => {
    // The apple is straight ahead, but so is the longer child's head.
    const state = game({ body: line({ x: 10, y: 10 }, 1, 4), dir: 'right' }, [{ x: 13, y: 10 }], {
      body: line({ x: 12, y: 10 }, -1, 8),
      dir: 'left',
    })
    expect(computerMove(state, seededRandom(1), never)).not.toBe('right')
  })

  it('does not cross right in front of the child, where it would be bitten', () => {
    // The apple is straight below, but the way there crosses the shorter child's path just ahead of its head.
    const body = [9, 8, 7, 6, 5, 4].map((y) => ({ x: 13, y }))
    const state = game({ body, dir: 'down' }, [{ x: 13, y: 14 }], { body: line({ x: 10, y: 10 }, 1, 4), dir: 'right' })
    expect(computerMove(state, seededRandom(1), never)).not.toBe('down')
    // With the child elsewhere it goes straight for the apple.
    const clear = game({ body, dir: 'down' }, [{ x: 13, y: 14 }])
    expect(computerMove(clear, seededRandom(1), never)).toBe('down')
  })

  it('makes no move while it is off the field', () => {
    const state = game({ body: [], dir: 'left', respawnIn: 5 }, [])
    expect(computerMove(state, seededRandom(1))).toBeUndefined()
  })

  it('beats a child who does nothing but can be beaten by a child chasing apples', () => {
    const play = (child: (state: GameState) => Dir | undefined, seed: number) => {
      const random = seededRandom(seed)
      let state = newGame(random)
      for (let i = 0; i < 600; i++) state = step(state, { child: child(state), computer: computerMove(state, random) }, random)
      return state
    }
    // A child who never steers keeps crashing into the wall.
    expect(leader(play(() => undefined, 7))).toBe('computer')
    // The same greedy player, with no mistakes, as the child: wins some games.
    const greedy = (state: GameState) => {
      const mirrored: GameState = {
        ...state,
        snakes: {
          child: { ...state.snakes.computer, id: 'child' },
          computer: { ...state.snakes.child, id: 'computer' },
        },
      }
      return computerMove(mirrored, seededRandom(state.tick), never)
    }
    const wins = [1, 2, 3, 4, 5, 6].filter((seed) => leader(play(greedy, seed)) === 'child').length
    expect(wins).toBeGreaterThan(0)
  })
})
