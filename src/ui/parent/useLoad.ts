import { useCallback, useEffect, useState } from 'react'

export type Loaded<T> = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; value: T }

/** Loads what a tab shows; `reload` loads it again after a change. */
export function useLoad<T>(load: () => Promise<T>): [Loaded<T>, () => void] {
  const [state, setState] = useState<Loaded<T>>({ kind: 'loading' })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let cancelled = false
    load().then(
      (value) => !cancelled && setState({ kind: 'ready', value }),
      (error: unknown) => {
        console.error(error)
        if (!cancelled) setState({ kind: 'failed' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [load, version])
  return [state, useCallback(() => setVersion((v) => v + 1), [])]
}
