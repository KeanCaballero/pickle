import {
  Activity,
  Bell,
  ChevronRight,
  CircleHelp,
  History,
  Inbox,
  LogOut,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useUnread } from '../../app/activity'
import { useIsAdmin } from '../../app/admin'
import { auth } from '../../app/auth'
import { useMyGroups } from '../../app/groups'
import { useInbox } from '../../app/inbox'
import { activePrimaryTabIndex, PRIMARY_TABS, useMobileNav } from '../../app/navContext'
import { useOverall } from '../../app/overallHooks'
import { useSession } from '../../app/session'
import { useTheme, type ThemePref } from '../../app/theme'
import { triggerAppTourReplay } from '../../app/tourEvents'
import { turnOffAlerts } from '../../lib/push'
import { buzz } from '../../lib/vibration'
import { Segmented } from '../../ui'
import { Avatar } from '../Avatar'
import { BrandIcon } from '../Logo'
import { TAB_ICONS } from './AnimatedNavIcons'

/**
 * Feature 9 — Slide-over side menu:
 * Full-height spring drawer with live drag-to-dismiss momentum, player card,
 * primary destinations, inbox/activity shortcuts, user groups, and theme switcher.
 */
export function SideMenuDrawer() {
  const { surface } = useMobileNav()
  if (surface !== 'side-menu') return null
  return <SideMenuDrawerContent />
}

function SideMenuDrawerContent() {
  const { closeOverlay, openSearch } = useMobileNav()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { player, playerId, signOut } = useSession()
  const groups = useMyGroups()
  const { unread: inboxUnread } = useInbox()
  const activityUnread = useUnread()
  const admin = useIsAdmin()
  const theme = useTheme()
  const board = useOverall()

  const panelRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const dragRef = useRef<{ active: boolean; id: number; startX: number; startY: number; startTime: number; locked: 'x' | 'y' | null; lastX: number }>({
    active: false,
    id: -1,
    startX: 0,
    startY: 0,
    startTime: 0,
    locked: null,
    lastX: 0,
  })

  useEffect(() => {
    const id = window.requestAnimationFrame(() => closeBtnRef.current?.focus())
    return () => window.cancelAnimationFrame(id)
  }, [])

  const activeTabIdx = activePrimaryTabIndex(pathname)
  const myRankIdx = board?.data?.findIndex((e) => e.player.id === playerId) ?? -1
  const myRating = myRankIdx >= 0 ? board?.data?.[myRankIdx]?.rating : undefined

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if ((e.target as HTMLElement).closest('input,select,textarea')) return
    dragRef.current = {
      active: true,
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: null,
      lastX: e.clientX,
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d.active || d.id !== e.pointerId) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      d.locked = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'
      if (d.locked === 'x') {
        e.currentTarget.setPointerCapture?.(e.pointerId)
        if (panelRef.current) panelRef.current.style.transition = 'none'
      }
    }
    if (d.locked !== 'x') return
    d.lastX = e.clientX
    // Allow dragging left freely; apply gentle friction if pulled right past boundary.
    const offset = dx < 0 ? dx : dx * 0.14
    if (panelRef.current) {
      panelRef.current.style.transform = `translate3d(${offset}px, 0, 0)`
    }
  }

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d.active || d.id !== e.pointerId) return
    d.active = false
    const panel = panelRef.current
    if (panel) panel.style.transition = ''
    if (d.locked === 'x') {
      const dx = d.lastX - d.startX
      const elapsed = Math.max(1, performance.now() - d.startTime)
      const velocity = Math.abs(dx) / elapsed
      if (dx < -72 || (dx < -24 && velocity > 0.18)) {
        buzz(8)
        closeOverlay()
        return
      }
      if (panel) panel.style.transform = ''
    }
  }

  async function switchPlayer() {
    closeOverlay()
    await turnOffAlerts()
    await auth.signOut()
    signOut()
    navigate('/profiles', { replace: true })
  }

  return (
    <div
      className="fixed inset-0 z-40 flex"
      role="dialog"
      aria-modal="true"
      aria-label="Side navigation menu"
    >
      <div
        aria-hidden="true"
        onClick={closeOverlay}
        className="pk-scrim fixed inset-0 bg-black/60 backdrop-blur-[3px]"
      />

      <aside
        ref={panelRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="pk-side-drawer relative z-10 flex h-dvh w-[min(84vw,20.5rem)] flex-col border-r border-line/85 bg-surface/98 pt-[max(0.875rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--pk-shadow-phone)] backdrop-blur-2xl"
      >
        {/* Brand bar */}
        <div className="flex items-center justify-between gap-2 px-4 pb-3">
          <Link
            to="/home"
            viewTransition
            onClick={closeOverlay}
            className="pressable inline-flex min-h-11 items-center gap-2.5 rounded-full pr-3"
          >
            <BrandIcon className="size-7" />
            <span className="display text-lg font-bold tracking-tight text-text">
              Pickle<span className="text-accent">.</span>
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openSearch(false)}
              aria-label="Open quick search"
              className="pressable grid size-11 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
            >
              <Search className="size-5" aria-hidden />
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={closeOverlay}
              aria-label="Close side menu"
              className="pressable grid size-11 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          {player && (
            <Link
              to="/me"
              viewTransition
              onClick={closeOverlay}
              className="pk-row-interactive mb-4 flex items-center gap-3 rounded-2xl border border-line/80 bg-page/70 p-3 hover:bg-raised"
            >
              <Avatar avatar={player.avatar} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-text">{player.display_name}</p>
                <p className="numeric text-xs text-muted">
                  {myRating !== undefined ? `PickleRank ${myRating} · #${myRankIdx + 1}` : 'View your profile'}
                </p>
              </div>
              <ChevronRight className="pk-row-chevron size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          )}

          <p className="px-3 pb-1.5 text-xs font-semibold text-muted">Navigate</p>
          <ul className="flex flex-col gap-0.5">
            {PRIMARY_TABS.map((t, i) => {
              const Icon = TAB_ICONS[t.to]
              const on = i === activeTabIdx
              return (
                <li key={t.to}>
                  <Link
                    to={t.to}
                    viewTransition
                    onClick={closeOverlay}
                    className={`pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold ${
                      on ? 'bg-raised text-text' : 'text-muted hover:bg-raised/60 hover:text-text'
                    }`}
                  >
                    <Icon active={on} className={`size-5 ${on ? 'text-accent' : ''}`} />
                    <span className="flex-1">{t.label}</span>
                    {on && <span aria-hidden className="size-2 rounded-full bg-accent" />}
                  </Link>
                </li>
              )
            })}
          </ul>

          <p className="mt-5 px-3 pb-1.5 text-xs font-semibold text-muted">Quick access</p>
          <ul className="flex flex-col gap-0.5">
            <li>
              <Link
                to="/inbox"
                viewTransition
                onClick={closeOverlay}
                className={`pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold ${
                  pathname === '/inbox' ? 'bg-raised text-text' : 'text-muted hover:bg-raised/60 hover:text-text'
                }`}
              >
                <Inbox className={`size-5 ${pathname === '/inbox' ? 'text-accent' : ''}`} aria-hidden />
                <span className="flex-1">Inbox</span>
                {inboxUnread > 0 && (
                  <span className="numeric rounded-full bg-ball px-2 py-0.5 text-xs font-bold text-ink">
                    {inboxUnread}
                  </span>
                )}
              </Link>
            </li>
            <li>
              <Link
                to="/activity"
                viewTransition
                onClick={closeOverlay}
                className={`pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold ${
                  pathname === '/activity' ? 'bg-raised text-text' : 'text-muted hover:bg-raised/60 hover:text-text'
                }`}
              >
                <Activity className={`size-5 ${pathname === '/activity' ? 'text-accent' : ''}`} aria-hidden />
                <span className="flex-1">Activity</span>
                {activityUnread && <span aria-hidden className="size-2 rounded-full bg-accent" />}
              </Link>
            </li>
            <li>
              <Link
                to="/play/pick"
                viewTransition
                onClick={closeOverlay}
                className={`pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold ${
                  pathname === '/play/pick' ? 'bg-raised text-text' : 'text-muted hover:bg-raised/60 hover:text-text'
                }`}
              >
                <SlidersHorizontal className="size-5" aria-hidden />
                <span className="flex-1">Pick teams</span>
              </Link>
            </li>
            <li>
              <Link
                to="/matches"
                viewTransition
                onClick={closeOverlay}
                className={`pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold ${
                  pathname === '/matches' ? 'bg-raised text-text' : 'text-muted hover:bg-raised/60 hover:text-text'
                }`}
              >
                <History className="size-5" aria-hidden />
                <span className="flex-1">Your games</span>
              </Link>
            </li>
            <li>
              <Link
                to="/alerts"
                viewTransition
                onClick={closeOverlay}
                className="pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold text-muted hover:bg-raised/60 hover:text-text"
              >
                <Bell className="size-5" aria-hidden />
                <span className="flex-1">Turn alerts</span>
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  buzz(8)
                  closeOverlay()
                  triggerAppTourReplay()
                }}
                className="pk-row-interactive flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left font-semibold text-muted hover:bg-raised/60 hover:text-text"
              >
                <CircleHelp className="size-5 text-accent" aria-hidden />
                <span className="flex-1">App tutorial</span>
              </button>
            </li>
            {admin && (
              <li>
                <Link
                  to="/admin"
                  viewTransition
                  onClick={closeOverlay}
                  className="pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold text-muted hover:bg-raised/60 hover:text-text"
                >
                  <ShieldCheck className="size-5" aria-hidden />
                  <span className="flex-1">Admin</span>
                </Link>
              </li>
            )}
          </ul>

          {groups && groups.length > 0 && (
            <>
              <p className="mt-5 px-3 pb-1.5 text-xs font-semibold text-muted">Your groups</p>
              <ul className="flex flex-col gap-0.5">
                {groups.slice(0, 5).map((g) => {
                  const on = pathname === `/groups/${g.id}`
                  return (
                    <li key={g.id}>
                      <Link
                        to={`/groups/${g.id}`}
                        viewTransition
                        onClick={closeOverlay}
                        className={`pk-row-interactive flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold ${
                          on ? 'bg-raised text-text' : 'text-muted hover:bg-raised/60 hover:text-text'
                        }`}
                      >
                        <Users className={`size-4 shrink-0 ${on ? 'text-accent' : ''}`} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{g.name}</span>
                        <ChevronRight className="pk-row-chevron size-4 shrink-0 text-muted" aria-hidden />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>

        {/* Footer appearance & sign out */}
        <div className="border-t border-line/80 px-3 pt-3">
          <Segmented<ThemePref>
            label="Menu appearance"
            value={theme.pref}
            onChange={theme.setPref}
            options={[
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
          />
          <button
            type="button"
            onClick={() => void switchPlayer()}
            className="pressable mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold text-muted hover:bg-raised hover:text-text"
          >
            <LogOut className="size-4" aria-hidden />
            Switch player
          </button>
        </div>
      </aside>
    </div>
  )
}
