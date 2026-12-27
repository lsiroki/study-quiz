import { useState } from 'react'
import type { Account, Auth } from '../../auth/Auth'
import { de } from '../i18n/de'
import { signInFailure } from './failure'

const t = de.account

/** Runs a sign-in from a tap, tracking whether it is under way and why it failed. */
function useSignIn(auth: Auth) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (options?: { switchAccount?: boolean }) => {
    setBusy(true)
    setError(null)
    try {
      await auth.signIn(options)
    } catch (failure) {
      console.error(failure)
      setError(signInFailure(failure))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

/** The first screen on a new device: sign in with the child's Google account. */
export function SignInScreen({ auth }: { auth: Auth }) {
  const { busy, error, run } = useSignIn(auth)
  return (
    <section className="card signin" aria-labelledby="signin-title">
      <img className="signin-logo" src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" />
      <h1 id="signin-title">{t.welcome}</h1>
      <p className="muted">{t.intro}</p>
      <button type="button" className="button button-primary" disabled={busy} onClick={() => void run()}>
        {busy ? t.signingIn : t.signIn}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="muted small">{t.permissionNote}</p>
      <p className="muted small">{t.familyLinkNote}</p>
    </section>
  )
}

/** The device knows the account, but Google needs a tap for a new token (a new day, say). */
export function ConnectScreen({ auth, account }: { auth: Auth; account: Account }) {
  const { busy, error, run } = useSignIn(auth)
  return (
    <section className="card signin" aria-labelledby="connect-title">
      <img className="signin-logo" src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" />
      <h1 id="connect-title">{t.welcomeBack}</h1>
      <p className="signin-account">{t.continueAs(account.email)}</p>
      <p className="muted">{t.continueHint}</p>
      <button type="button" className="button button-primary" disabled={busy} onClick={() => void run()}>
        {busy ? t.signingIn : t.continue}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="actions actions-center">
        <button type="button" className="button button-quiet" disabled={busy} onClick={() => void run({ switchAccount: true })}>
          {t.otherAccount}
        </button>
      </div>
    </section>
  )
}
