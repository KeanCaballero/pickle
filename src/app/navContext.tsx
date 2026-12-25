import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

export type NavSurface = 'pill' | 'bar-menu' | 'search' | 'side-menu'

export interface BackTarget {
  to: string
  label: string
}

export interface PrimaryTabDef {
  to: '/home' | '/play' | '/groups' | '/rankings' | '/me'
  label: string
  also?: RegExp
}

export const PRIMARY_TABS: readonly PrimaryTabDef[] = [
  { to: '/home', label: 'Home' },
  { to: '/play', label: 'Play', also: /^\/play\// },
  { to: '/groups', label: 'Groups', also: /^\/(groups|tournaments)\// },
  { to: '/rankings', label: 'Rankings', also: /^\/players\// },
  { to: '/me', label: 'Me', also: /^\/(matches|admin)(\/|$)/ },
]

export const ROOT_TAB_PATHS = new Set<string>(PRIMARY_TABS.map((t) => t.to))

export function isRootTabPath(pathname: string): boolean {
  return ROOT_TAB_PATHS.has(pathname)
}

export function activePrimaryTabIndex(pathname: string): number {
  return PRIMARY_TABS.findIndex((t) => pathname === t.to || t.also?.test(pathname))
}

export function resolveFallbackBack(pathname: string): BackTarget {
  const mGroupSub = pathname.match(/^\/groups\/([^/]+)\/(tournaments|games)\/new$/)
  if (mGroupSub) return { to: `/groups/${mGroupSub[1]}`, label: 'Group' }
  if (/^\/groups\/[^/]+$/.test(pathname)) return { to: '/groups', label: 'Groups' }
  if (pathname === '/play/pick') return { to: '/play', label: 'Roulette' }
  if (/^\/players\/[^/]+$/.test(pathname)) return { to: '/rankings', label: 'Rankings' }
  if (/^\/matches\/[^/]+$/.test(pathname)) return { to: '/matches', label: 'Games' }
  if (pathname === '/matches') return { to: '/me', label: 'Me' }
  if (pathname === '/inbox') return { to: '/activity', label: 'Activity' }
  if (pathname === '/activity') return { to: '/home', label: 'Home' }
  const mGameEdit = pathname.match(/^\/games\/([^/]+)\/edit$/)
  if (mGameEdit) return { to: `/games/${mGameEdit[1]}`, label: 'Game' }
  if (/^\/games\/[^/]+$/.test(pathname)) return { to: '/groups', label: 'Groups' }
  if (/^\/tournaments\/[^/]+$/.test(pathname)) return { to: '/groups', label: 'Groups' }
  if (pathname === '/admin') return { to: '/me', label: 'Me' }
  return { to: '/home', label: 'Home' }
}

interface MobileNavState {
  inAppShell: boolean
  surface: NavSurface
  condensed: boolean
  instantSearch: boolean
  headerCollapsed: boolean
  backTarget: BackTarget | null
  openSearch: (viaKeyboard?: boolean) => void
  openBarMenu: () => void
  openSideMenu: () => void
  closeOverlay: () => void
  setCondensed: (v: boolean) => void
  setHeaderCollapsed: (v: boolean) => void
  registerBackTarget: (target: BackTarget | null) => void
}

const noop = () => {}

const DEFAULT_NAV_STATE: MobileNavState = {
  inAppShell: false,
  surface: 'pill',
  condensed: false,
  instantSearch: false,
  headerCollapsed: false,
  backTarget: null,
  openSearch: noop,
  openBarMenu: noop,
  openSideMenu: noop,
  closeOverlay: noop,
  setCondensed: noop,
  setHeaderCollapsed: noop,
  registerBackTarget: noop,
}

const MobileNavContext = createContext<MobileNavState>(DEFAULT_NAV_STATE)

export function useMobileNav() {
  return useContext(MobileNavContext)
}

export function MobileNavProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [surface, setSurface] = useState<NavSurface>('pill')
  const [condensed, setCondensed] = useState(false)
  const [instantSearch, setInstantSearch] = useState(false)
  const [headerCollapsed, setHeaderCollapsed] = useState(false)
  const [backTarget, setBackTarget] = useState<BackTarget | null>(null)
  const surfaceRef = useRef<NavSurface>('pill')
  surfaceRef.current = surface

  // Close overlays and expand dock cleanly whenever the route changes.
  useEffect(() => {
    setSurface('pill')
    setCondensed(false)
    setHeaderCollapsed(false)
  }, [pathname])

  // Lock background scroll while full overlays (search or side menu) are open.
  useEffect(() => {
    if (surface === 'pill') return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [surface])

  const openSearch = useCallback((viaKeyboard = false) => {
    setInstantSearch(viaKeyboard)
    setCondensed(false)
    setSurface('search')
  }, [])

  const openBarMenu = useCallback(() => {
    setCondensed(false)
    setSurface((s) => (s === 'bar-menu' ? 'pill' : 'bar-menu'))
  }, [])

  const openSideMenu = useCallback(() => {
    setCondensed(false)
    setSurface('side-menu')
  }, [])

  const closeOverlay = useCallback(() => {
    setSurface('pill')
  }, [])

  // Keyboard shortcuts: Cmd/Ctrl+K opens instant search; Esc dismisses any nav overlay.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (document.querySelector('dialog[open]')) return
        e.preventDefault()
        if (surfaceRef.current === 'search') {
          setSurface('pill')
        } else {
          setInstantSearch(true)
          setCondensed(false)
          setSurface('search')
        }
        return
      }
      if (e.key === 'Escape' && surfaceRef.current !== 'pill') {
        e.preventDefault()
        setSurface('pill')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Scroll-aware pill compaction with direction anchor hysteresis (zero bounce flicker).
  useEffect(() => {
    let raf = 0
    let lastY = window.scrollY
    let anchorY = window.scrollY
    let dir: 'up' | 'down' | null = null

    const evaluate = () => {
      raf = 0
      if (surfaceRef.current !== 'pill') return
      const y = Math.max(0, window.scrollY)
      const doc = document.documentElement
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight)

      // Expand near the very top or when the page isn't meaningfully scrollable.
      if (y < 36 || maxScroll < 120) {
        setCondensed(false)
        lastY = y
        anchorY = y
        dir = null
        return
      }

      // Expand comfortably near the very bottom so footer links aren't cramped.
      if (maxScroll > 140 && maxScroll - y < 44) {
        setCondensed(false)
        lastY = y
        anchorY = y
        return
      }

      const delta = y - lastY
      if (Math.abs(delta) < 2) return

      const nextDir: 'up' | 'down' = delta > 0 ? 'down' : 'up'
      if (nextDir !== dir) {
        dir = nextDir
        anchorY = lastY
      }

      if (dir === 'down' && y > 64 && y - anchorY > 22) {
        setCondensed(true)
      } else if (dir === 'up' && anchorY - y > 18) {
        setCondensed(false)
      }
      lastY = y
    }

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(evaluate)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [pathname])

  const value = useMemo<MobileNavState>(
    () => ({
      inAppShell: true,
      surface,
      condensed,
      instantSearch,
      headerCollapsed,
      backTarget,
      openSearch,
      openBarMenu,
      openSideMenu,
      closeOverlay,
      setCondensed,
      setHeaderCollapsed,
      registerBackTarget: setBackTarget,
    }),
    [surface, condensed, instantSearch, headerCollapsed, backTarget, openSearch, openBarMenu, openSideMenu, closeOverlay],
  )

  return <MobileNavContext.Provider value={value}>{children}</MobileNavContext.Provider>
}
