import { useState, type ReactNode } from 'react'
import type { Services } from '../services'
import { ChildApp } from './child/ChildApp'
import { HeaderStats } from './HeaderStats'
import { HeaderStatsContext, type HeaderStatsValue } from './headerStatsContext'
import { de } from './i18n/de'
import { ServicesContext } from './ServicesContext'
import { ParentApp } from './parent/ParentApp'
import { useOnline } from './useOnline'

export function App({ services, updateBanner }: { services: Services; updateBanner?: ReactNode }) {
  const online = useOnline()
  const [stats, setStats] = useState<HeaderStatsValue | null>(null)
  // The parent area replaces the child's screens while it is open; the child stays picked.
  const [area, setArea] = useState<{ parent: boolean; childId?: string }>({ parent: false })
  return (
    <ServicesContext.Provider value={services}>
      <HeaderStatsContext.Provider value={setStats}>
        <div className="app">
          <header className="app-header">
            <img className="app-logo" src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" />
            <span className="app-name">{de.app.name}</span>
            {stats && <HeaderStats stats={stats} />}
            {services.demo && (
              <span className="chip" title={de.app.demoBadgeTitle}>
                {de.app.demoBadge}
              </span>
            )}
          </header>
          {!online && (
            <div className="banner banner-offline" role="status">
              {de.status.offline}
            </div>
          )}
          {updateBanner}
          <main className="app-main">
            {area.parent ? (
              <ParentApp childId={area.childId} onClose={(childId) => setArea({ parent: false, childId })} />
            ) : (
              <ChildApp
                initialChildId={area.childId}
                onParent={(childId) => setArea({ parent: true, ...(childId ? { childId } : {}) })}
              />
            )}
          </main>
        </div>
      </HeaderStatsContext.Provider>
    </ServicesContext.Provider>
  )
}
