import { useCallback, useEffect, useRef, useState } from 'react'
import { computerMove, computerRests } from '../../game/computer'
import { isOpposite, leader, newGame, size, step, type Dir, type GameEvent, type GameState, type Snake } from '../../game/snake'
import { de } from '../i18n/de'

/** The game's pace: one move every 150 ms. */
export const TICK_MS = 150

type Phase = 'ready' | 'playing' | 'paused' | 'over'

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
}

const ARROWS: Record<Dir, string> = { up: '▲', down: '▼', left: '◀', right: '▶' }

const COLORS = {
  light: '#e6f4dd',
  dark: '#d9edcd',
  child: '#2fa564',
  childHead: '#1b7f4b',
  computer: '#f4a03c',
  computerHead: '#d9731a',
  apple: '#e5383b',
  leaf: '#3a8f3a',
}

/** What the child is told about the last step, from the child's side; undefined for nothing worth a line. */
function message(events: readonly GameEvent[]): string | undefined {
  for (const event of events) {
    if (event.kind === 'eaten') return event.by === 'child' ? de.game.event.ate : de.game.event.eaten
    if (event.kind === 'bite') return event.by === 'child' ? de.game.event.bite(event.pieces) : de.game.event.bitten
    if (event.kind === 'crash' && event.snake === 'child') return de.game.event.crash
  }
  for (const event of events) if (event.kind === 'apple' && event.snake === 'child') return de.game.event.apple
  return undefined
}

function draw(canvas: HTMLCanvasElement, state: GameState) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const cell = canvas.width / state.width
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? COLORS.light : COLORS.dark
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  for (const apple of state.apples) {
    const cx = (apple.x + 0.5) * cell
    const cy = (apple.y + 0.55) * cell
    ctx.fillStyle = COLORS.apple
    ctx.beginPath()
    ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = COLORS.leaf
    ctx.beginPath()
    ctx.ellipse(cx + cell * 0.12, cy - cell * 0.38, cell * 0.14, cell * 0.07, -0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const snake of [state.snakes.computer, state.snakes.child]) {
    const child = snake.id === 'child'
    snake.body.forEach((part, i) => {
      const inset = i === 0 ? cell * 0.04 : cell * 0.1
      ctx.fillStyle = i === 0 ? (child ? COLORS.childHead : COLORS.computerHead) : child ? COLORS.child : COLORS.computer
      ctx.beginPath()
      ctx.roundRect(part.x * cell + inset, part.y * cell + inset, cell - inset * 2, cell - inset * 2, cell * 0.3)
      ctx.fill()
    })
    const head = snake.body[0]
    if (!head) continue
    // Two eyes, looking where the snake goes.
    const look = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[snake.dir]
    const side = [look[1]!, look[0]!]
    for (const s of [-1, 1]) {
      const ex = (head.x + 0.5 + look[0]! * 0.18 + side[0]! * s * 0.2) * cell
      const ey = (head.y + 0.5 + look[1]! * 0.18 + side[1]! * s * 0.2) * cell
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(ex, ey, cell * 0.13, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1f2544'
      ctx.beginPath()
      ctx.arc(ex + look[0]! * cell * 0.04, ey + look[1]! * cell * 0.04, cell * 0.06, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/** A snake's length above the field and below it, smaller, its record when it has been longer, or that it is about to come back. */
function Score({ snake, name }: { snake: Snake; name: string }) {
  const length = size(snake)
  return (
    <span className={`snake-score snake-score-${snake.id}`}>
      <span className="snake-length">{de.game.length(name, length)}</span>
      {snake.body.length === 0 ? (
        <small>{de.game.back}</small>
      ) : (
        snake.longest > length && <small>{de.game.record(snake.longest)}</small>
      )}
    </span>
  )
}

const clock = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/**
 * The snake game after a quiz (D-26): the child's green snake against the computer's orange one,
 * for the play time the quiz's stars earned. Arrow keys (or WASD), swipes on the board or the
 * buttons below steer; the game pauses when the app goes to the background.
 */
export function SnakeScreen({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const totalTicks = Math.max(1, Math.round((seconds * 1000) / TICK_MS))
  const [frame, setFrame] = useState<GameState>(() => newGame(Math.random))
  const game = useRef<GameState>(frame)
  const [phase, setPhase] = useState<Phase>('ready')
  const [note, setNote] = useState<{ text: string; tick: number } | null>(null)
  const queue = useRef<Dir[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const primary = useRef<HTMLButtonElement>(null)

  const steer = useCallback((dir: Dir) => {
    const last = queue.current.at(-1) ?? game.current.snakes.child.dir
    if (dir === last || (isOpposite(dir, last) && game.current.snakes.child.body.length > 1)) return
    if (queue.current.length < 3) queue.current.push(dir)
  }, [])

  useEffect(() => {
    if (canvas.current) draw(canvas.current, frame)
  }, [frame])

  useEffect(() => {
    primary.current?.focus()
  }, [phase])

  useEffect(() => {
    if (phase !== 'playing') return
    const timer = setInterval(() => {
      const state = game.current
      const rests = computerRests(state.tick)
      const next = step(
        state,
        { child: queue.current.shift(), computer: rests ? undefined : computerMove(state, Math.random) },
        Math.random,
        rests ? ['computer'] : [],
      )
      game.current = next
      setFrame(next)
      const text = message(next.events)
      if (text) setNote({ text, tick: next.tick })
      if (next.tick >= totalTicks) setPhase('over')
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [phase, totalTicks])

  useEffect(() => {
    if (phase !== 'playing') return
    const onKey = (event: KeyboardEvent) => {
      const dir = KEYS[event.key] ?? KEYS[event.key.toLowerCase()]
      if (!dir) return
      event.preventDefault()
      steer(dir)
    }
    const onHide = () => document.visibilityState === 'hidden' && setPhase('paused')
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [phase, steer])

  const remaining = (totalTicks - frame.tick) * TICK_MS
  const child = frame.snakes.child
  const computer = frame.snakes.computer
  const outcome = leader(frame)
  const showNote = note && frame.tick - note.tick < 10 ? note.text : undefined

  return (
    <div className="snake">
      <div className="snake-hud">
        <Score snake={child} name={de.game.you} />
        <span className="snake-clock" aria-label={de.game.timeLeft}>
          ⏱ {clock(remaining)}
        </span>
        <Score snake={computer} name={de.game.computer} />
      </div>

      <div className="snake-board">
        <canvas
          ref={canvas}
          width={640}
          height={640}
          role="img"
          aria-label={de.game.board}
          onPointerDown={(event) => (swipe.current = { x: event.clientX, y: event.clientY })}
          onPointerMove={(event) => {
            const start = swipe.current
            if (!start || phase !== 'playing') return
            const dx = event.clientX - start.x
            const dy = event.clientY - start.y
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
            steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
            swipe.current = { x: event.clientX, y: event.clientY }
          }}
          onPointerUp={() => (swipe.current = null)}
          onPointerCancel={() => (swipe.current = null)}
        />

        {phase === 'ready' && (
          <div className="snake-overlay" role="dialog" aria-labelledby="snake-title">
            <h1 id="snake-title">{de.game.title}</h1>
            <p>{de.game.intro}</p>
            <p className="muted">{de.game.rules}</p>
            <p className="muted">{de.game.controls}</p>
            <button ref={primary} type="button" className="button button-primary" onClick={() => setPhase('playing')}>
              {de.game.start}
            </button>
          </div>
        )}
        {phase === 'paused' && (
          <div className="snake-overlay" role="dialog" aria-labelledby="snake-paused">
            <h1 id="snake-paused">{de.game.paused}</h1>
            <button ref={primary} type="button" className="button button-primary" onClick={() => setPhase('playing')}>
              {de.game.resume}
            </button>
          </div>
        )}
        {phase === 'over' && (
          <div className="snake-overlay" role="dialog" aria-labelledby="snake-over">
            <p className="snake-over-eyebrow">{de.game.overTitle}</p>
            <h1 id="snake-over">{outcome === 'child' ? de.game.won : outcome === 'computer' ? de.game.lost : de.game.draw}</h1>
            <p className="snake-final">
              {de.game.finalTitle} {de.game.final(child.longest, computer.longest)}
            </p>
            <button ref={primary} type="button" className="button button-primary" onClick={onDone}>
              {de.game.done}
            </button>
          </div>
        )}
      </div>

      <p className="snake-note" aria-hidden="true">
        {showNote ?? ' '}
      </p>

      <div className="snake-pad" role="group" aria-label={de.game.controlsLabel}>
        {(['up', 'left', 'right', 'down'] as const).map((dir) => (
          <button
            key={dir}
            type="button"
            className={`snake-key snake-key-${dir}`}
            aria-label={de.game.dir[dir]}
            disabled={phase !== 'playing'}
            onPointerDown={(event) => {
              event.preventDefault()
              steer(dir)
            }}
            onClick={(event) => {
              // A tap already steered on pointer down; this is for the keyboard (Enter, Space).
              if (event.detail === 0) steer(dir)
            }}
          >
            {ARROWS[dir]}
          </button>
        ))}
      </div>

      <div className="snake-actions">
        {phase === 'playing' && (
          <button type="button" className="button button-quiet" onClick={() => setPhase('paused')}>
            {de.game.pause}
          </button>
        )}
        {phase !== 'over' && (
          <button type="button" className="button button-quiet" onClick={() => setPhase('over')}>
            {de.game.stop}
          </button>
        )}
      </div>
    </div>
  )
}
