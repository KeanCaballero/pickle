import {
  Activity,
  Bell,
  ChevronRight,
  CircleHelp,
  History,
  Inbox,
  ListOrdered,
  Menu,
  Moon,
  Plus,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useUnread } from '../../app/activity'
import { useMyGroups } from '../../app/groups'
import { useInbox } from '../../app/inbox'
import { activePrimaryTabIndex, PRIMARY_TABS, useMobileNav, type PrimaryTabDef } from '../../app/navContext'
import { useTheme, type ThemePref } from '../../app/theme'
import { triggerAppTourReplay } from '../../app/tourEvents'
import { buzz } from '../../lib/vibration'
import { Segmented } from '../../ui'
import { TAB_ICONS } from './AnimatedNavIcons'

interface ShortcutAction {
  id: string
  label: string
  detail?: string
  icon: LucideIcon
  badge?: string
  run: () => void
}

type GestureMode = 'idle' | 'scrub' | 'expand-up' | 'collapse-down' | 'long-press'

/**
 * Unified responsive navigation frame:
 * - Mobile (<768px):
 *   1. Floating pill dock with gliding active capsule
 *   2. Detached thumb-zone Search orb right beside the pill
 *   3. Animated SVG tab icons
 *   4. Scroll-aware shrink/expand compaction
 *   6. Horizontal pill-scrub to switch tabs
 *   7. Long-press contextual shortcuts popover anchored per tab
 *   8. Drag-up / tap handle so the pill morphs upward into a quick menu
 * - Tablet/Desktop (>=768px):
 *   Clean left rail preserving the single <nav aria-label="Primary"> landmark.
 */
export function FloatingPillDock() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { surface, condensed, openSearch, openBarMenu, openSideMenu, closeOverlay } = useMobileNav()
  const groups = useMyGroups()
  const { unread: inboxUnread } = useInbox()
  const activityUnread = useUnread()
  const theme = useTheme()

  const barMenuOpen = surface === 'bar-menu'
  const activeIdx = activePrimaryTabIndex(pathname)
  const onInbox = pathname === '/inbox' || pathname === '/activity'

  // Feature 6: live pill scrub index while sliding thumb across the pill
  const [scrubIdx, setScrubIdx] = useState<number | null>(null)
  // Feature 7: long-press shortcut popover anchored to a specific tab index (0..4)
  const [shortcutIdx, setShortcutIdx] = useState<number | null>(null)

  const pillRef = useRef<HTMLDivElement>(null)
  const navListRef = useRef<HTMLUListElement>(null)
  const suppressClickUntilRef = useRef(0)
  const longPressTimerRef = useRef<number | null>(null)
  const gestureRef = useRef<{
    active: boolean
    pointerId: number
    startX: number
    startY: number
    lastX: number
    lastY: number
    startTime: number
    tabIdx: number
    mode: GestureMode
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTime: 0,
    tabIdx: -1,
    mode: 'idle',
  })

  // Close long-press popover on route change, overlay change, or Escape.
  useEffect(() => {
    setShortcutIdx(null)
    setScrubIdx(null)
  }, [pathname, surface])

  useEffect(() => {
    if (shortcutIdx === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShortcutIdx(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcutIdx])

  useEffect(
    () => () => {
      if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current)
    },
    [],
  )

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  const go = (to: string) => {
    setShortcutIdx(null)
    closeOverlay()
    navigate(to)
  }

  const shortcutsForTab = useMemo(() => {
    const nextTheme = theme.resolved === 'dark' ? 'light' : 'dark'
    const map: Record<PrimaryTabDef['to'], ShortcutAction[]> = {
      '/home': [
        { id: 'h-new', label: 'New match', detail: 'Start Court Roulette', icon: Plus, run: () => go('/play') },
        {
          id: 'h-inbox',
          label: 'Inbox',
          detail: inboxUnread > 0 ? `${inboxUnread} unread` : 'Invites & court calls',
          icon: Inbox,
          badge: inboxUnread > 0 ? String(inboxUnread) : undefined,
          run: () => go('/inbox'),
        },
        { id: 'h-act', label: 'Activity feed', detail: 'Recent group updates', icon: Activity, run: () => go('/activity') },
      ],
      '/play': [
        { id: 'p-roulette', label: 'Court Roulette', detail: 'Auto-shuffle courts', icon: Shuffle, run: () => go('/play') },
        { id: 'p-pick', label: 'Pick teams manually', detail: 'Set Team A vs Team B', icon: SlidersHorizontal, run: () => go('/play/pick') },
        { id: 'p-history', label: 'Your games', detail: 'Filter match history', icon: History, run: () => go('/matches') },
      ],
      '/groups': [
        ...(groups ?? []).slice(0, 3).map((g) => ({
          id: `g-${g.id}`,
          label: g.name,
          detail: 'Open group board',
          icon: Users,
          run: () => go(`/groups/${g.id}`),
        })),
        { id: 'g-all', label: 'All groups', detail: 'Join or create a group', icon: Plus, run: () => go('/groups') },
      ],
      '/rankings': [
        { id: 'r-overall', label: 'Overall PickleRank', detail: 'All-time leaderboard', icon: ListOrdered, run: () => go('/rankings') },
        ...(groups ?? []).slice(0, 2).map((g) => ({
          id: `r-${g.id}`,
          label: g.name,
          detail: 'Group rankings',
          icon: Users,
          run: () => go(`/rankings?group=${encodeURIComponent(g.id)}`),
        })),
      ],
      '/me': [
        { id: 'm-games', label: 'Your games', detail: 'Search & filter history', icon: History, run: () => go('/matches') },
        {
          id: 'm-inbox',
          label: 'Inbox',
          detail: inboxUnread > 0 ? `${inboxUnread} unread` : 'All caught up',
          icon: Inbox,
          badge: inboxUnread > 0 ? String(inboxUnread) : undefined,
          run: () => go('/inbox'),
        },
        {
          id: 'm-theme',
          label: nextTheme === 'light' ? 'Switch to Light' : 'Switch to Dark',
          detail: 'Instant theme flip',
          icon: nextTheme === 'light' ? Sun : Moon,
          run: () => {
            theme.setPref(nextTheme)
            setShortcutIdx(null)
          },
        },
        { id: 'm-alerts', label: 'Turn alerts', detail: 'Notification settings', icon: Bell, run: () => go('/alerts') },
      ],
    }
    return map
  }, [groups, inboxUnread, theme.resolved])

  const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth < 768

  const tabIndexFromClientX = (clientX: number): number => {
    const list = navListRef.current
    if (!list) return -1
    const rect = list.getBoundingClientRect()
    if (rect.width <= 0) return -1
    const ratio = (clientX - rect.left) / rect.width
    return Math.max(0, Math.min(PRIMARY_TABS.length - 1, Math.floor(ratio * PRIMARY_TABS.length)))
  }

  const onPillPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isMobileViewport()) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    const target = e.target as HTMLElement
    // Do not hijack interactive controls inside the expanded menu or shortcut popover.
    if (target.closest('[data-shortcut-popover]')) return
    if (barMenuOpen && target.closest('button, a, input, select') && !target.closest('[data-pill-handle]')) return

    const tabEl = target.closest<HTMLElement>('[data-tab-index]')
    const tabIdx = tabEl ? Number(tabEl.dataset.tabIndex) : -1

    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startTime: performance.now(),
      tabIdx,
      mode: 'idle',
    }

    clearLongPressTimer()
    if (!barMenuOpen && tabIdx >= 0) {
      longPressTimerRef.current = window.setTimeout(() => {
        if (!gestureRef.current.active || gestureRef.current.mode !== 'idle') return
        gestureRef.current.mode = 'long-press'
        suppressClickUntilRef.current = performance.now() + 450
        buzz(14)
        setShortcutIdx(tabIdx)
      }, 380)
    }
  }

  const onPillPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current
    if (!g.active || g.pointerId !== e.pointerId) return

    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    g.lastX = e.clientX
    g.lastY = e.clientY

    if (Math.hypot(dx, dy) > 9) {
      clearLongPressTimer()
    }

    if (g.mode === 'idle') {
      if (!barMenuOpen && dy < -18 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        g.mode = 'expand-up'
        setShortcutIdx(null)
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } else if (barMenuOpen && dy > 14 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        g.mode = 'collapse-down'
        e.currentTarget.setPointerCapture?.(e.pointerId)
        if (pillRef.current) pillRef.current.style.transition = 'none'
      } else if (!barMenuOpen && g.tabIdx >= 0 && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        g.mode = 'scrub'
        setShortcutIdx(null)
        e.currentTarget.setPointerCapture?.(e.pointerId)
        const nextIdx = tabIndexFromClientX(e.clientX)
        if (nextIdx >= 0) setScrubIdx(nextIdx)
      }
    }

    if (g.mode === 'scrub') {
      const nextIdx = tabIndexFromClientX(e.clientX)
      if (nextIdx >= 0) {
        setScrubIdx((prev) => {
          if (prev !== nextIdx) buzz(8)
          return nextIdx
        })
      }
    } else if (g.mode === 'collapse-down' && pillRef.current) {
      const dragY = dy > 0 ? dy : dy * 0.18
      pillRef.current.style.transform = `translate3d(0, ${dragY}px, 0)`
    } else if (g.mode === 'expand-up' && pillRef.current) {
      const lift = Math.max(-22, dy * 0.28)
      pillRef.current.style.transform = `translate3d(0, ${lift}px, 0)`
    }
  }

  const finishPillGesture = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current
    clearLongPressTimer()
    if (!g.active || g.pointerId !== e.pointerId) return
    g.active = false

    const dx = g.lastX - g.startX
    const dy = g.lastY - g.startY
    const elapsed = Math.max(1, performance.now() - g.startTime)
    const velocityY = Math.abs(dy) / elapsed

    if (pillRef.current) {
      pillRef.current.style.transition = ''
      pillRef.current.style.transform = ''
    }

    if (g.mode === 'expand-up') {
      suppressClickUntilRef.current = performance.now() + 400
      if (dy < -24 || velocityY > 0.14) {
        buzz(10)
        if (!barMenuOpen) openBarMenu()
      }
    } else if (g.mode === 'collapse-down') {
      suppressClickUntilRef.current = performance.now() + 400
      if (dy > 62 || (dy > 18 && velocityY > 0.11)) {
        buzz(8)
        closeOverlay()
      }
    } else if (g.mode === 'scrub') {
      suppressClickUntilRef.current = performance.now() + 350
      const targetIdx = tabIndexFromClientX(g.lastX)
      setScrubIdx(null)
      if (targetIdx >= 0 && targetIdx !== activeIdx) {
        const dest = PRIMARY_TABS[targetIdx]
        if (dest) navigate(dest.to)
      }
    } else if (g.mode === 'long-press') {
      suppressClickUntilRef.current = performance.now() + 350
    }
    void dx
  }

  const onTabClick = (e: ReactMouseEvent<HTMLAnchorElement>) => {
    if (performance.now() < suppressClickUntilRef.current) {
      e.preventDefault()
      return
    }
    setShortcutIdx(null)
    if (barMenuOpen) closeOverlay()
  }

  const onTabContextMenu = (e: ReactMouseEvent<HTMLAnchorElement>, idx: number) => {
    if (!isMobileViewport()) return
    e.preventDefault()
    setShortcutIdx((cur) => (cur === idx ? null : idx))
  }

  const displayIdx = scrubIdx !== null ? scrubIdx : activeIdx
  const activeShortcutTab = shortcutIdx !== null ? PRIMARY_TABS[shortcutIdx] : null
  const activeShortcuts = activeShortcutTab ? shortcutsForTab[activeShortcutTab.to] : []
  // Edge-safe anchor classes & origin so popovers NEVER clip on 360px–430px phones.
  const popoverPositionClass =
    shortcutIdx === null
      ? ''
      : shortcutIdx <= 1
        ? 'left-0'
        : shortcutIdx === 2
          ? 'left-1/2 -translate-x-1/2'
          : 'right-0'
  const popoverOrigin =
    shortcutIdx === 0
      ? '14% bottom'
      : shortcutIdx === 1
        ? '36% bottom'
        : shortcutIdx === 2
          ? '50% bottom'
          : shortcutIdx === 3
            ? '74% bottom'
            : '90% bottom'

  return (
    <>
      {/* Backdrop scrim for expanded pill menu or long-press popover (mobile) */}
      {(barMenuOpen || shortcutIdx !== null) && (
        <div
          aria-hidden="true"
          onClick={() => {
            setShortcutIdx(null)
            if (barMenuOpen) closeOverlay()
          }}
          className="pk-scrim fixed inset-0 z-20 bg-black/50 backdrop-blur-[2px] md:hidden"
        />
      )}

      <div
        data-nav-dock=""
        data-condensed={condensed && !barMenuOpen ? 'true' : undefined}
        data-menu-open={barMenuOpen ? 'true' : undefined}
        className={`pointer-events-none fixed inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-[540px] gap-1.5 sm:inset-x-3 sm:gap-2 md:pointer-events-auto md:inset-x-auto md:top-0 md:bottom-0 md:left-0 md:mx-0 md:w-[5.75rem] md:max-w-none md:flex-col md:items-stretch md:gap-0 md:border-r md:border-line md:bg-page/95 md:px-2 md:pt-[max(1.25rem,env(safe-area-inset-top))] md:pb-5 md:backdrop-blur-md ${
          barMenuOpen ? 'items-end' : 'items-center'
        }`}
      >
        {/* Desktop brand mark */}
        <Link
          to="/home"
          viewTransition
          aria-label="PICKLE home"
          className="mb-3 hidden min-h-11 items-center justify-center rounded-2xl transition-colors hover:bg-raised md:flex"
        >
          <span className="display text-2xl font-extrabold tracking-tight text-text">
            P<span className="text-accent">.</span>
          </span>
        </Link>

        {/* Desktop quick search button (Cmd/Ctrl+K) */}
        <button
          type="button"
          data-tour="quick-search"
          onClick={() => openSearch(false)}
          aria-label="Search"
          title="Quick search (Ctrl+K)"
          className="pressable mb-2 hidden min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold text-muted transition-colors hover:bg-surface hover:text-text md:flex"
        >
          <Search className="size-5" aria-hidden />
          Search
        </button>

        {/* Floating Pill (mobile) / Primary Nav Rail (desktop) */}
        <div
          ref={pillRef}
          data-tour="primary-nav"
          onPointerDown={onPillPointerDown}
          onPointerMove={onPillPointerMove}
          onPointerUp={finishPillGesture}
          onPointerCancel={finishPillGesture}
          className={`pk-floating-pill pointer-events-auto relative min-w-0 flex-1 border border-line/85 bg-surface/94 shadow-[var(--pk-shadow-pill)] backdrop-blur-2xl md:flex md:flex-1 md:flex-col md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none ${
            barMenuOpen
              ? 'rounded-[1.85rem] px-2 pt-1 pb-1.5'
              : condensed
                ? 'rounded-[1.75rem] px-1 pt-0.5 pb-1'
                : 'rounded-[2rem] px-1 pt-0.5 pb-1.5'
          }`}
        >
          {/* Feature 7: Long-press contextual shortcut popover anchored directly over the pressed tab */}
          {activeShortcutTab && shortcutIdx !== null && (
            <div
              data-shortcut-popover=""
              style={{ transformOrigin: popoverOrigin }}
              className={`pk-shortcut-popover absolute bottom-full z-40 mb-3 w-[min(15.5rem,calc(100vw-1.5rem))] overflow-hidden rounded-[1.5rem] border border-line/90 bg-surface/98 p-1.5 shadow-[var(--pk-shadow-phone)] backdrop-blur-2xl md:hidden ${popoverPositionClass}`}
            >
              <div className="flex items-center justify-between pl-3 pr-1 py-0.5">
                <span className="text-xs font-semibold text-muted">{activeShortcutTab.label} shortcuts</span>
                <button
                  type="button"
                  aria-label="Close shortcuts"
                  onClick={() => setShortcutIdx(null)}
                  className="pressable grid size-11 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <div role="menu" aria-label={`${activeShortcutTab.label} shortcuts`} className="flex flex-col gap-0.5">
                {activeShortcuts.map((item) => {
                  const ItemIcon = item.icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={item.run}
                      className="pk-row-interactive flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-raised"
                    >
                      <ItemIcon className="size-4 shrink-0 text-accent" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-text">{item.label}</span>
                        {item.detail && <span className="block truncate text-xs text-muted">{item.detail}</span>}
                      </span>
                      {item.badge && (
                        <span className="numeric rounded-full bg-ball px-2 py-0.5 text-xs font-bold text-ink">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Feature 8: Tactile morph handle — WCAG 2.2 AA >=24px target height; tap or drag up to morph bar into menu */}
          <div className="flex justify-center md:hidden">
            <button
              type="button"
              data-pill-handle=""
              aria-label={barMenuOpen ? 'Collapse navigation menu' : 'Expand navigation menu'}
              aria-expanded={barMenuOpen}
              onClick={() => {
                if (performance.now() < suppressClickUntilRef.current) return
                openBarMenu()
              }}
              className="group flex h-6 w-28 touch-none items-center justify-center rounded-full focus-visible:outline-offset-0"
            >
              <span
                aria-hidden="true"
                className={`h-1 rounded-full transition-[width,background-color] duration-200 ease-snap ${
                  barMenuOpen ? 'w-11 bg-accent' : 'w-8 bg-line group-hover:bg-muted'
                }`}
              />
            </button>
          </div>

          {/* Feature 8: Expanded menu tray morphing seamlessly inside the pill container */}
          {barMenuOpen && (
            <div
              role="region"
              aria-label="Quick navigation menu"
              className="pk-bar-menu-tray px-1.5 pt-1 pb-2.5 md:hidden"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                <p className="text-sm font-semibold text-text">Quick menu</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={openSideMenu}
                    className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-raised px-3 text-xs font-semibold text-text hover:bg-line"
                  >
                    <Menu className="size-4 text-accent" aria-hidden />
                    All menu
                  </button>
                  <button
                    type="button"
                    onClick={closeOverlay}
                    aria-label="Close quick menu"
                    className="pressable grid size-11 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              </div>

              {/* 2x2 Quick Action grid */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => go('/play')}
                  className="pk-card-hover pressable flex min-h-13 items-center gap-2.5 rounded-2xl bg-ball px-3.5 py-2.5 text-left text-ink"
                >
                  <Shuffle className="size-5 shrink-0" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">New match</span>
                    <span className="block truncate text-xs opacity-75">Court Roulette</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => go('/play/pick')}
                  className="pk-card-hover pressable flex min-h-13 items-center gap-2.5 rounded-2xl bg-raised px-3.5 py-2.5 text-left text-text"
                >
                  <SlidersHorizontal className="size-5 shrink-0 text-accent" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">Pick teams</span>
                    <span className="block truncate text-xs text-muted">Manual sides</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => go('/inbox')}
                  className="pk-card-hover pressable flex min-h-13 items-center gap-2.5 rounded-2xl bg-raised px-3.5 py-2.5 text-left text-text"
                >
                  <span className="relative shrink-0">
                    <Inbox className="size-5 text-accent" aria-hidden />
                    {inboxUnread > 0 && (
                      <span aria-hidden className="absolute -top-1 -right-1 size-2 rounded-full bg-live ring-2 ring-raised" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">Inbox</span>
                    <span className="block truncate text-xs text-muted">
                      {inboxUnread > 0 ? `${inboxUnread} unread` : 'Caught up'}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => go('/activity')}
                  className="pk-card-hover pressable flex min-h-13 items-center gap-2.5 rounded-2xl bg-raised px-3.5 py-2.5 text-left text-text"
                >
                  <span className="relative shrink-0">
                    <Activity className="size-5 text-accent" aria-hidden />
                    {activityUnread && (
                      <span aria-hidden className="absolute -top-1 -right-1 size-2 rounded-full bg-accent ring-2 ring-raised" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">Activity</span>
                    <span className="block truncate text-xs text-muted">Group feed</span>
                  </span>
                </button>
              </div>

              {/* Jump to Group strip */}
              {groups && groups.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 px-1 text-xs font-semibold text-muted">Jump to group</p>
                  <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                    {groups.slice(0, 5).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => go(`/groups/${g.id}`)}
                        className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-line bg-page/75 px-3.5 text-xs font-semibold text-text hover:bg-raised"
                      >
                        <Users className="size-3.5 text-accent" aria-hidden />
                        <span className="max-w-[9rem] truncate">{g.name}</span>
                        <ChevronRight className="size-3.5 text-muted" aria-hidden />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick controls row: Search + Tutorial + Theme */}
              <div className="mt-3 flex items-center gap-2 border-t border-line/70 pt-3">
                <button
                  type="button"
                  onClick={() => openSearch(false)}
                  aria-label="Open quick search"
                  className="pressable grid size-11 shrink-0 place-items-center rounded-full bg-raised text-text hover:bg-line"
                >
                  <Search className="size-5 text-accent" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    buzz(8)
                    closeOverlay()
                    triggerAppTourReplay()
                  }}
                  aria-label="Start app tutorial"
                  title="App tutorial"
                  className="pressable grid size-11 shrink-0 place-items-center rounded-full bg-raised text-text hover:bg-line"
                >
                  <CircleHelp className="size-5 text-accent" aria-hidden />
                </button>
                <Segmented<ThemePref>
                  label="Quick appearance"
                  className="flex-1"
                  value={theme.pref}
                  onChange={theme.setPref}
                  options={[
                    ['system', 'System'],
                    ['light', 'Light'],
                    ['dark', 'Dark'],
                  ]}
                />
              </div>
            </div>
          )}

          {/* Single Primary navigation landmark (strictly the 5 primary tabs) */}
          <nav aria-label="Primary" className="md:flex md:flex-1 md:flex-col">
            <ul
              ref={navListRef}
              className="relative grid grid-cols-5 touch-none md:flex md:flex-1 md:flex-col md:gap-1.5 md:touch-auto"
            >
              {/* Gliding active capsule inside the mobile floating pill */}
              {displayIdx >= 0 && (
                <li
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 z-0 w-1/5 p-0.5 transition-transform duration-200 ease-[var(--ease-spring)] md:hidden"
                  style={{ transform: `translate3d(${displayIdx * 100}%, 0, 0)` }}
                >
                  <span className="block size-full rounded-[1.5rem] bg-raised/95 ring-1 ring-line/80 shadow-[var(--pk-shadow)]" />
                </li>
              )}

              {PRIMARY_TABS.map(({ to, label }, idx) => {
                const Icon = TAB_ICONS[to]
                const on = activeIdx === idx
                const highlighted = displayIdx === idx
                return (
                  <li key={to} className="relative z-10 min-w-0">
                    <Link
                      to={to}
                      viewTransition
                      data-tab-index={idx}
                      aria-current={on ? 'page' : undefined}
                      onClick={onTabClick}
                      onContextMenu={(e) => onTabContextMenu(e, idx)}
                      className={`pk-nav-tab pressable flex flex-col items-center justify-center rounded-[1.5rem] px-0 text-xs font-semibold transition-[min-height,color] duration-200 ease-snap md:min-h-14 md:gap-1 md:rounded-2xl md:px-0.5 ${
                        condensed && !barMenuOpen ? 'min-h-11 gap-0' : 'min-h-[3.25rem] gap-0.5'
                      } ${
                        highlighted
                          ? 'text-text md:bg-raised md:shadow-[var(--pk-shadow)]'
                          : 'text-muted hover:text-text md:hover:bg-surface'
                      }`}
                    >
                      <Icon
                        active={highlighted}
                        className={`pk-nav-ico ${condensed && !barMenuOpen ? 'size-[1.35rem]' : 'size-[1.4rem]'} ${
                          highlighted ? 'text-accent' : ''
                        }`}
                      />
                      <span
                        className={`pk-pill-label max-w-full truncate tracking-[-0.02em] leading-tight transition-[opacity,max-height,transform] duration-200 ease-snap md:max-h-5 md:tracking-normal md:opacity-100 md:transform-none ${
                          condensed && !barMenuOpen
                            ? 'max-h-0 -translate-y-1 overflow-hidden opacity-0'
                            : 'max-h-5 translate-y-0 opacity-100'
                        }`}
                      >
                        {label}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </div>

        {/* Feature 2: Detached right-thumb Search orb (mobile only, hides cleanly while bar-menu is expanded) */}
        {!barMenuOpen && (
          <button
            type="button"
            data-thumb-search=""
            data-tour="quick-search"
            onClick={() => {
              buzz(8)
              openSearch(false)
            }}
            aria-label="Search"
            className={`pk-thumb-search pressable pointer-events-auto grid shrink-0 place-items-center rounded-full border border-line/85 bg-surface/94 text-text shadow-[var(--pk-shadow-pill)] backdrop-blur-2xl transition-[width,height,transform] duration-200 ease-snap hover:bg-raised md:hidden ${
              condensed ? 'size-12' : 'size-[3.25rem] sm:size-[3.5rem]'
            }`}
          >
            <Search className="size-5 text-accent" aria-hidden />
          </button>
        )}

        {/* Desktop rail Inbox shortcut */}
        <Link
          to="/inbox"
          viewTransition
          aria-current={onInbox ? 'page' : undefined}
          aria-label={inboxUnread > 0 ? `Inbox, ${inboxUnread} unread` : 'Inbox'}
          className={`pressable relative mt-2 hidden min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition-colors md:flex ${
            onInbox ? 'bg-raised text-text shadow-[var(--pk-shadow)]' : 'text-muted hover:bg-surface hover:text-text'
          }`}
        >
          <span className="relative">
            <Inbox className={`size-5 ${onInbox ? 'text-accent' : ''}`} aria-hidden />
            {inboxUnread > 0 && (
              <span aria-hidden className="absolute -top-1 -right-1.5 size-2.5 rounded-full border-2 border-page bg-accent" />
            )}
          </span>
          Inbox
        </Link>

        {/* Desktop rail Tutorial (?) button */}
        <button
          type="button"
          onClick={triggerAppTourReplay}
          aria-label="App tutorial"
          title="Interactive app tutorial"
          className="pressable mt-1 hidden min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold text-muted transition-colors hover:bg-surface hover:text-text md:flex"
        >
          <CircleHelp className="size-5" aria-hidden />
          Guide
        </button>
      </div>
    </>
  )
}
