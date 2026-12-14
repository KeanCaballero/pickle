import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './app/App'
import { applyTheme, getThemePref, watchSystemTheme } from './app/theme'
import { listenForInstall } from './lib/install'

// Before the first paint, so there's no flash of the wrong theme (CSP allows no inline script).
applyTheme(getThemePref())
watchSystemTheme()
listenForInstall()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
