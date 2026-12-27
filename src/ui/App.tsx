import { useState, type ReactNode } from 'react'
import type { Services } from '../services'
import { ChildApp } from './child/ChildApp'
import { HeaderStats } from './HeaderStats'
import { HeaderStatsContext, type HeaderStatsValue } from './headerStatsContext'
import { de } from './i18n/de'
import { ServicesContext } from './ServicesContext'
import { ParentApp } from './parent/ParentApp'
import { SyncBanner } from './SyncBanner'
import { useOnline } from './useOnline'

/** The header, the banners and the main area, around any screen (also the sign-in). */
export function AppFrame({
  children,
  header,
  banners,
  updateBanner,
}: {
  children: ReactNode
  /** More in the header after the app's name: stars, streak, the demo chip. */
  header?: ReactNode
  /** Banners below the offline one. */
  banners?: ReactNode
  updateBanner?: ReactNode
}) {
  const online = useOnline()
  return (
    <div className="app">
      <header className="app-header">
        <img className="app-logo" src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" />
        <span className="app-name">{de.app.name}</span>
        {header}
      </header>
      {!online && (
        <div className="banner banner-offline" role="status">
          {de.status.offline}
        </div>
      )}
      {banners}
      {updateBanner}
      <main className="app-main">{children}</main>
    </div>
  )
}

export function App({ services, updateBanner }: { services: Services; updateBanner?: ReactNode }) {
  const [stats, setStats] = useState<HeaderStatsValue | null>(null)
  // The parent area replaces the child's screens while it is open; the child stays picked.
  const [area, setArea] = useState<{ parent: boolean; childId?: string }>({ parent: false })
  return (
    <ServicesContext.Provider value={services}>
      <HeaderStatsContext.Provider value={setStats}>
        <AppFrame
          updateBanner={updateBanner}
          banners={<SyncBanner />}
          header={
            <>
              {stats && <HeaderStats stats={stats} />}
              {services.demo && (
                <span className="chip" title={de.app.demoBadgeTitle}>
                  {de.app.demoBadge}
                </span>
              )}
            </>
          }
        >
          {area.parent ? (
            <ParentApp childId={area.childId} onClose={(childId) => setArea({ parent: false, childId })} />
          ) : (
            <ChildApp
              initialChildId={area.childId}
              onParent={(childId) => setArea({ parent: true, ...(childId ? { childId } : {}) })}
            />
          )}
        </AppFrame>
      </HeaderStatsContext.Provider>
    </ServicesContext.Provider>
  )
}
