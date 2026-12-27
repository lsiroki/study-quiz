import { de } from '../i18n/de'
import type { SaveState } from './useSave'

/** What a save came to: under way, failed, or its message. */
export function SaveNote({ state }: { state: SaveState }) {
  if (state.kind === 'saving') return <p className="muted small" role="status">{de.parent.saving}</p>
  if (state.kind === 'failed') return <p className="form-error" role="alert">{de.parent.saveFailed}</p>
  if (state.kind === 'done' && state.message) return <p className="form-done" role="status">{state.message}</p>
  return null
}
