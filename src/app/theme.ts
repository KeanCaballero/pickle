/** Light / dark theme (M9). Each device remembers System, Light or Dark. */
import { useCallback, useEffect, useState } from 'react'

export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

const KEY = 'pickle.theme'
const QUERY = '(prefers-color-scheme: dark)'
const BAR: Record<Theme, string> = { dark: '#111311', light: '#f3f5f0' }

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function setThemePref(p: ThemePref) {
  try {
    if (p === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, p)
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
}

export const resolveTheme = (p: ThemePref, systemDark: boolean): Theme => (p === 'system' ? (systemDark ? 'dark' : 'light') : p)

const systemDark = () => (typeof matchMedia === 'function' ? matchMedia(QUERY).matches : true)

/** Set <html data-theme> and the browser bar color. Returns the theme applied. */
export function applyTheme(p: ThemePref): Theme {
  const t = resolveTheme(p, systemDark())
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t])
  return t
}

/** App-wide: while the pref is System, follow the phone's light/dark switch on every screen. */
export function watchSystemTheme(): () => void {
  if (typeof matchMedia !== 'function') return () => {}
  const mq = matchMedia(QUERY)
  const onChange = () => {
    if (getThemePref() === 'system') applyTheme('system')
  }
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function useTheme() {
  const [pref, setPrefState] = useState<ThemePref>(getThemePref)
  const [resolved, setResolved] = useState<Theme>(() => resolveTheme(pref, systemDark()))

  useEffect(() => {
    setResolved(applyTheme(pref))
    if (pref !== 'system' || typeof matchMedia !== 'function') return
    const mq = matchMedia(QUERY)
    const onChange = () => setResolved(applyTheme('system'))
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [pref])

  const setPref = useCallback((p: ThemePref) => {
    setThemePref(p)
    setPrefState(p)
  }, [])

  return { pref, resolved, setPref }
}
