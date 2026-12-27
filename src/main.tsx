import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createServices } from './services'
import { App } from './ui/App'
import { de } from './ui/i18n/de'
import { UpdateBanner } from './ui/UpdateBanner'
import './ui/styles.css'

document.title = de.app.name
const root = createRoot(document.getElementById('root')!)

createServices(window.location.search).then(
  (services) =>
    root.render(
      <StrictMode>
        <App services={services} updateBanner={<UpdateBanner />} />
      </StrictMode>,
    ),
  (error: unknown) => {
    console.error(error)
    root.render(<p className="error">{de.status.loadFailed}</p>)
  },
)
