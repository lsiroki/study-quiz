import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { de } from '../i18n/de'
import { SnakeScreen, TICK_MS } from './SnakeScreen'

describe('SnakeScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('counts the play time down while playing, pauses, and ends when it is up', () => {
    const onDone = vi.fn()
    render(<SnakeScreen seconds={3} onDone={onDone} />)
    const clock = screen.getByLabelText(de.game.timeLeft)
    expect(clock).toHaveTextContent('0:03')
    expect(screen.getByRole('button', { name: de.game.dir.up })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: de.game.start }))
    expect(screen.getByRole('button', { name: de.game.dir.up })).toBeEnabled()
    act(() => vi.advanceTimersByTime(1000 + TICK_MS))
    expect(clock).toHaveTextContent('0:02')

    fireEvent.click(screen.getByRole('button', { name: de.game.pause }))
    act(() => vi.advanceTimersByTime(5000))
    expect(clock).toHaveTextContent('0:02')
    fireEvent.click(screen.getByRole('button', { name: de.game.resume }))

    fireEvent.keyDown(window, { key: 'ArrowUp' })
    act(() => vi.advanceTimersByTime(3000))
    expect(screen.getByText(de.game.overTitle)).toBeInTheDocument()
    expect(screen.getByText(new RegExp(de.game.finalTitle))).toBeInTheDocument()
    expect(clock).toHaveTextContent('0:00')
    fireEvent.click(screen.getByRole('button', { name: de.game.done }))
    expect(onDone).toHaveBeenCalled()
  })
})
