import { useCallback, useEffect, useRef, useState } from 'react'

export type Loaded<T> = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; value: T }

interface Waiting {
  version: number
  resolve: () => void
}

/**
 * Loads what a tab shows; `reload` loads it again after a change. The promise `reload` returns
 * settles once the reloaded value (or the failure) is in the state, so a save can show its
 * message in the same render as the data it changed, never next to the old data.
 */
export function useLoad<T>(load: () => Promise<T>): [Loaded<T>, () => Promise<void>] {
  const [state, setState] = useState<Loaded<T>>({ kind: 'loading' })
  const [version, setVersion] = useState(0)
  const requested = useRef(0)
  const waiting = useRef<Waiting[]>([])

  useEffect(() => {
    let cancelled = false
    /** Settles the reloads this load answers; later ones wait for their own. */
    const settle = () => {
      const [done, rest] = partition(waiting.current, (w) => w.version <= version)
      waiting.current = rest
      for (const w of done) w.resolve()
    }
    load().then(
      (value) => {
        if (cancelled) return
        setState({ kind: 'ready', value })
        settle()
      },
      (error: unknown) => {
        console.error(error)
        if (cancelled) return
        setState({ kind: 'failed' })
        settle()
      },
    )
    return () => {
      cancelled = true
    }
  }, [load, version])

  // Gone before a reload finished: nothing will be shown, so let whoever waits go on.
  useEffect(
    () => () => {
      for (const w of waiting.current.splice(0)) w.resolve()
    },
    [],
  )

  const reload = useCallback(
    () =>
      new Promise<void>((resolve) => {
        const next = ++requested.current
        waiting.current.push({ version: next, resolve })
        setVersion(next)
      }),
    [],
  )
  return [state, reload]
}

function partition<T>(items: readonly T[], test: (item: T) => boolean): [T[], T[]] {
  return [items.filter(test), items.filter((item) => !test(item))]
}
