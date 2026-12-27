import { useState } from 'react'

export type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'failed' } | { kind: 'done'; message?: string }

/** Runs a save, tracking whether it is under way, failed, or done (with a message to show). */
export function useSave(): [SaveState, (save: () => Promise<string | void>) => Promise<boolean>] {
  const [state, setState] = useState<SaveState>({ kind: 'idle' })
  async function run(save: () => Promise<string | void>) {
    setState({ kind: 'saving' })
    try {
      const message = await save()
      setState({ kind: 'done', ...(message ? { message } : {}) })
      return true
    } catch (error) {
      console.error(error)
      setState({ kind: 'failed' })
      return false
    }
  }
  return [state, run]
}
