import type { ReactNode } from 'react'
import type { Services } from '../services'
import { HomeScreen } from './child/HomeScreen'
import { de } from './i18n/de'
import { ServicesContext } from './ServicesContext'
import { useOnline } from './useOnline'

export function App({ services, updateBanner }: { services: Services; updateBanner?: ReactNode }) {
  const online = useOnline()
  return (
    <ServicesContext.Provider value={services}>
      <div className="app">
        <header className="app-header">
          <img className="app-logo" src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" />
          <span className="app-name">{de.app.name}</span>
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
          <HomeScreen />
        </main>
      </div>
    </ServicesContext.Provider>
  )
}
