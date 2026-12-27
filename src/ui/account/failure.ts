import { AuthError } from '../../auth/Auth'
import { de } from '../i18n/de'

/** What to tell the user when a sign-in failed. */
export function signInFailure(error: unknown): string {
  return error instanceof AuthError ? de.account.failure[error.reason] : de.account.failure.failed
}
