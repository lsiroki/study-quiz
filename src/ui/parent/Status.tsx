import { de } from '../i18n/de'
import type { Loaded } from './useLoad'

/** "Einen Moment …" while a tab loads, or that it failed. */
export function Status({ state }: { state: Loaded<unknown> }) {
  return state.kind === 'failed' ? (
    <p className="error">{de.status.loadFailed}</p>
  ) : (
    <p className="muted">{de.status.loading}</p>
  )
}
