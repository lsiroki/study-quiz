import { act, renderHook, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useLoad, type Loaded } from './useLoad'

/** useLoad with a note set once a reload settled, as a save's message is; records every render. */
function renderLoad<T>(load: () => Promise<T>) {
  const renders: { state: Loaded<T>; note: boolean }[] = []
  const hook = renderHook(() => {
    const [state, reload] = useLoad(load)
    const [note, setNote] = useState(false)
    renders.push({ state, note })
    return {
      state,
      note,
      reloadThenNote: async () => {
        await reload()
        setNote(true)
      },
    }
  })
  return { ...hook, renders }
}

/**
 * Starts a reload as the app does: outside `act`, so React batches and renders on its own
 * schedule (inside `act` it would render the reload request at once, hiding what is tested).
 */
function outsideAct(start: () => void) {
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  const before = scope.IS_REACT_ACT_ENVIRONMENT
  scope.IS_REACT_ACT_ENVIRONMENT = false
  start()
  return waitFor(() => {}).finally(() => (scope.IS_REACT_ACT_ENVIRONMENT = before))
}

describe('useLoad', () => {
  it('settles a reload once the reloaded value is in, so what follows renders with it', async () => {
    let value = 1
    const { result, renders } = renderLoad(async () => value)
    await waitFor(() => expect(result.current.state).toEqual({ kind: 'ready', value: 1 }))

    value = 2
    await outsideAct(() => void result.current.reloadThenNote())
    await waitFor(() => expect(result.current.note).toBe(true))
    expect(result.current.state).toEqual({ kind: 'ready', value: 2 })
    // Never the note next to the old value.
    expect(renders.filter((r) => r.note && r.state.kind === 'ready' && r.state.value === 1)).toEqual([])
  })

  it('settles a reload that fails, with the failure shown', async () => {
    let fail = false
    const { result } = renderLoad(async () => {
      if (fail) throw new Error('offline')
      return 'ok'
    })
    await waitFor(() => expect(result.current.state.kind).toBe('ready'))

    fail = true
    const quiet = console.error
    console.error = () => {}
    try {
      await outsideAct(() => void result.current.reloadThenNote())
      await waitFor(() => expect(result.current.note).toBe(true))
    } finally {
      console.error = quiet
    }
    expect(result.current.state).toEqual({ kind: 'failed' })
  })

  it('lets a reload go on when the tab is closed before it finished', async () => {
    const { result, unmount } = renderHook(() => useLoad(() => new Promise<number>(() => {})))
    let reload!: Promise<void>
    act(() => void (reload = result.current[1]()))
    unmount()
    await expect(reload).resolves.toBeUndefined()
  })
})
