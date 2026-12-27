import { useRegisterSW } from 'virtual:pwa-register/react'
import { de } from './i18n/de'

/** Registers the service worker and offers to reload once a new version is cached. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null
  return (
    <div className="banner" role="status">
      <span>{de.status.updateReady}</span>
      <button type="button" className="button button-small" onClick={() => updateServiceWorker(true)}>
        {de.status.updateNow}
      </button>
    </div>
  )
}
