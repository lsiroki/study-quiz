import { useRef, useState, type PointerEvent } from 'react'
import { classes } from '../classes'
import { de } from '../i18n/de'

/** Where a tile can be dropped: a slot (by index) or back into the pool. */
type Target = number | 'pool'

interface Drag {
  tile: number
  x: number
  y: number
  over: Target | null
}

interface Pending {
  tile: number
  pointerId: number
  x: number
  y: number
  moved: boolean
}

/** How far a finger or mouse has to move before a press becomes a drag, in pixels. */
const DRAG_THRESHOLD = 8

export interface ArrangeBoardProps {
  /** The tiles to place, already scrambled. */
  tiles: readonly string[]
  /** For each slot, the index of the tile in it, or `null`. */
  slots: readonly (number | null)[]
  onChange: (slots: (number | null)[]) => void
  /** Matching: the left item next to each slot. Ordering: none, the slots are numbered. */
  labels?: readonly string[]
  /** After checking: whether each slot is right. The board is locked then. */
  results?: readonly boolean[]
}

/**
 * Slots and a pool of tiles, for matching and ordering questions. Touch-friendly both ways: drag
 * a tile onto a slot (or back to the pool), or tap: a tile goes into the highlighted slot (the
 * first free one, or the one tapped last); tapping a filled slot takes its tile out again.
 */
export function ArrangeBoard({ tiles, slots, onChange, labels, results }: ArrangeBoardProps) {
  const locked = results !== undefined
  const board = useRef<HTMLDivElement>(null)
  const pending = useRef<Pending | null>(null)
  /** A drag ends with a click on some element; it must not count as a tap. */
  const justDropped = useRef(false)
  const [chosen, setChosen] = useState<number | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)

  const firstFree = slots.indexOf(null)
  const active = chosen !== null && slots[chosen] === null ? chosen : firstFree === -1 ? null : firstFree
  const pool = tiles.map((_, i) => i).filter((i) => !slots.includes(i))

  function place(tile: number, slot: number) {
    const next = [...slots]
    const from = next.indexOf(tile)
    // From another slot, the two swap; from the pool, a tile already there goes back to the pool.
    if (from !== -1) next[from] = next[slot] ?? null
    next[slot] = tile
    setChosen(null)
    onChange(next)
  }

  function takeOut(tile: number) {
    const slot = slots.indexOf(tile)
    if (slot === -1) return
    const next = [...slots]
    next[slot] = null
    setChosen(slot)
    onChange(next)
  }

  const clickable = () => !locked && !justDropped.current

  function tapPoolTile(tile: number) {
    if (clickable() && active !== null) place(tile, active)
  }

  function tapSlot(slot: number) {
    if (!clickable()) return
    const tile = slots[slot]
    if (tile === null || tile === undefined) setChosen(slot)
    else takeOut(tile)
  }

  function targetAt(x: number, y: number): Target | null {
    const element = document.elementFromPoint?.(x, y)?.closest<HTMLElement>('[data-drop]')
    if (!element || !board.current?.contains(element)) return null
    const value = element.dataset.drop!
    return value === 'pool' ? 'pool' : Number(value)
  }

  const dragHandlers = (tile: number) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (locked || (event.pointerType === 'mouse' && event.button !== 0)) return
      pending.current = { tile, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      event.currentTarget.setPointerCapture?.(event.pointerId)
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const press = pending.current
      if (!press || press.pointerId !== event.pointerId) return
      if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_THRESHOLD) return
      press.moved = true
      setDrag({ tile, x: event.clientX, y: event.clientY, over: targetAt(event.clientX, event.clientY) })
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const press = pending.current
      pending.current = null
      if (!press || press.pointerId !== event.pointerId || !press.moved) return
      justDropped.current = true
      setTimeout(() => (justDropped.current = false), 50)
      setDrag(null)
      const target = targetAt(event.clientX, event.clientY)
      if (target === 'pool') takeOut(tile)
      else if (target !== null) place(tile, target)
    },
    onPointerCancel() {
      pending.current = null
      setDrag(null)
    },
  })

  const slotName = (i: number) => (labels ? de.quiz.slot(labels[i]!) : de.quiz.position(i + 1))
  const tileClass = (tile: number) => classes('tile', drag?.tile === tile && 'tile-dragging')

  return (
    <div className={classes('arrange', labels ? 'arrange-match' : 'arrange-order')} ref={board}>
      <ol className="slots">
        {slots.map((tile, i) => (
          <li key={i} className="slot-row">
            {labels ? (
              <span className="slot-label">{labels[i]}</span>
            ) : (
              <span className="slot-number" aria-hidden="true">
                {i + 1}.
              </span>
            )}
            <div
              data-drop={i}
              className={classes(
                'slot',
                !locked && active === i && 'slot-active',
                drag?.over === i && 'slot-over',
                results && (results[i] ? 'slot-right' : 'slot-wrong'),
              )}
            >
              {tile === null ? (
                <button
                  type="button"
                  className="slot-free"
                  disabled={locked}
                  aria-label={slotName(i)}
                  aria-pressed={active === i}
                  onClick={() => tapSlot(i)}
                >
                  {de.quiz.emptySlot}
                </button>
              ) : (
                <button
                  type="button"
                  className={tileClass(tile)}
                  disabled={locked}
                  aria-label={`${slotName(i)}: ${tiles[tile]}`}
                  onClick={() => tapSlot(i)}
                  {...dragHandlers(tile)}
                >
                  {tiles[tile]}
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {!locked && (
        <div
          data-drop="pool"
          className={classes('pool', drag?.over === 'pool' && 'pool-over')}
          role="group"
          aria-label={de.quiz.pool}
        >
          {pool.length === 0 ? (
            <p className="hint">{de.quiz.poolEmpty}</p>
          ) : (
            pool.map((tile) => (
              <button
                key={tile}
                type="button"
                className={tileClass(tile)}
                onClick={() => tapPoolTile(tile)}
                {...dragHandlers(tile)}
              >
                {tiles[tile]}
              </button>
            ))
          )}
        </div>
      )}
      {drag && (
        <span className="tile tile-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {tiles[drag.tile]}
        </span>
      )}
    </div>
  )
}
