import { useState } from 'react'
import { signInFailure } from './account/failure'
import { de } from './i18n/de'
import { useServices } from './ServicesContext'
import { useOnline } from './useOnline'
import { useSyncStatus } from './useSyncStatus'

const t = de.account.sync

/**
 * Says when changes wait for Drive: offline, while Google needs a tap for a new token (with
 * "Verbinden", which gives it that tap), or when Drive refused a write.
 */
export function SyncBanner() {
  const { auth, sync } = useServices()
  const status = useSyncStatus(sync)
  const online = useOnline()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!online) {
    return status.pending > 0 ? (
      <div className="banner banner-offline banner-sub" role="status">
        {t.pendingOffline(status.pending)}
      </div>
    ) : null
  }
  if (status.state === 'signin') {
    const connect = async () => {
      setBusy(true)
      setError(null)
      try {
        await auth.signIn()
      } catch (failure) {
        console.error(failure)
        setError(signInFailure(failure))
      } finally {
        setBusy(false)
      }
    }
    return (
      <div className="banner banner-sync" role="status">
        <span>
          {t.signinNeeded}
          {status.pending > 0 && ` ${t.pending(status.pending)}`}
        </span>
        <button type="button" className="button button-small" disabled={busy} onClick={() => void connect()}>
          {t.connect}
        </button>
        {error && <span className="banner-error">{error}</span>}
      </div>
    )
  }
  if (status.state === 'error') {
    return (
      <div className="banner banner-sync" role="status">
        {t.error}
      </div>
    )
  }
  return null
}
