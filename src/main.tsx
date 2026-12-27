import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { boot } from './services'
import { App } from './ui/App'
import { GoogleRoot } from './ui/GoogleRoot'
import { de } from './ui/i18n/de'
import { UpdateBanner } from './ui/UpdateBanner'
import './ui/styles.css'

document.title = de.app.name
const root = createRoot(document.getElementById('root')!)

boot(window.location.search).then(
  (started) =>
    root.render(
      <StrictMode>
        {started.kind === 'demo' ? (
          <App services={started.services} updateBanner={<UpdateBanner />} />
        ) : (
          <GoogleRoot gate={started.gate} updateBanner={<UpdateBanner />} />
        )}
      </StrictMode>,
    ),
  (error: unknown) => {
    console.error(error)
    root.render(<p className="error">{de.status.loadFailed}</p>)
  },
)
