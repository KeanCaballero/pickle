import { ChevronLeft, ChevronRight, Menu } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  activePrimaryTabIndex,
  isRootTabPath,
  PRIMARY_TABS,
  resolveFallbackBack,
  useMobileNav,
} from '../../app/navContext'
import { buzz } from '../../lib/vibration'
import { TAB_ICONS } from './AnimatedNavIcons'

type SwipeKind = 'back' | 'side-menu' | 'tab-prev' | 'tab-next'

interface SwipeFeedback {
  kind: SwipeKind
  progress: number // 0..1+
  ready: boolean
  label: string
  tabTo?: (typeof PRIMARY_TABS)[number]['to']
}

const COMMIT_PX = 76
const VELOCITY_COMMIT = 0.28
const EDGE_PX = 26

/** Walk ancestors to ensure we never hijack native horizontal scrolling (tablists, brackets, sliders). */
function isInsideHorizontalScrollOrInput(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null
  while (el && el !== document.body) {
    const tag = el.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
    if (el.hasAttribute('data-no-tab-swipe') || el.hasAttribute('data-nav-dock')) return true
    if (el.getAttribute('role') === 'tablist' || el.getAttribute('role') === 'slider') return true
    const style = window.getComputedStyle(el)
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 2
    ) {
      return true
    }
    el = el.parentElement
  }
  return false
}

/**
 * Features 6, 9 (edge-swipe), and 10:
 * - On the 5 primary tabs:
 *   • Left-edge swipe right (<= 26px) opens the Slide-over side menu (#9)
 *   • Horizontal swipe anywhere else switches adjacent tabs (#6)
 * - On any nested sub-page:
 *   • Swipe right from anywhere navigates back with an elastic progress pill (#10)
 *
 * Uses a floating GPU-composited edge indicator (never sets `transform` on an ancestor
 * of fixed-position children like ActionBar).
 */
export function SwipeGestureLayer() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { surface, backTarget, openSideMenu } = useMobileNav()
  const [feedback, setFeedback] = useState<SwipeFeedback | null>(null)

  const stateRef = useRef({
    pathname,
    surface,
    backTarget,
  })
  stateRef.current = { pathname, surface, backTarget }

  const activeRef = useRef<{
    tracking: boolean
    touchId: number
    startX: number
    startY: number
    lastX: number
    startTime: number
    locked: SwipeKind | 'vertical' | null
    buzzed: boolean
  }>({
    tracking: false,
    touchId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    startTime: 0,
    locked: null,
    buzzed: false,
  })

  useEffect(() => {
    setFeedback(null)
  }, [pathname])

  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 768) return
      if (e.touches.length !== 1) {
        activeRef.current.tracking = false
        setFeedback(null)
        return
      }
      if (stateRef.current.surface !== 'pill') return
      if (document.querySelector('dialog[open], [data-shortcut-popover]')) return
      if (isInsideHorizontalScrollOrInput(e.target)) return

      const t = e.touches[0]!
      activeRef.current = {
        tracking: true,
        touchId: t.identifier,
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        startTime: performance.now(),
        locked: null,
        buzzed: false,
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      const a = activeRef.current
      if (!a.tracking) return
      const t = [...e.touches].find((x) => x.identifier === a.touchId)
      if (!t) return

      const dx = t.clientX - a.startX
      const dy = t.clientY - a.startY
      a.lastX = t.clientX

      if (!a.locked) {
        if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return
        if (Math.abs(dy) * 1.35 >= Math.abs(dx)) {
          a.locked = 'vertical'
          a.tracking = false
          return
        }

        const { pathname: path } = stateRef.current
        const isRoot = isRootTabPath(path)

        if (isRoot) {
          if (a.startX <= EDGE_PX && dx > 0) {
            a.locked = 'side-menu'
          } else {
            const idx = activePrimaryTabIndex(path)
            if (dx > 0 && idx > 0) a.locked = 'tab-prev'
            else if (dx < 0 && idx >= 0 && idx < PRIMARY_TABS.length - 1) a.locked = 'tab-next'
            else {
              a.locked = 'vertical'
              a.tracking = false
              return
            }
          }
        } else {
          // Sub-page: swipe right from anywhere to go back!
          if (dx > 0) {
            a.locked = 'back'
          } else {
            a.locked = 'vertical'
            a.tracking = false
            return
          }
        }
      }

      if (a.locked === 'vertical') return

      const directional = a.locked === 'tab-next' ? Math.max(0, -dx) : Math.max(0, dx)
      const progress = Math.min(1.2, directional / COMMIT_PX)
      const ready = directional >= COMMIT_PX

      if (ready && !a.buzzed) {
        a.buzzed = true
        buzz(10)
      } else if (!ready && a.buzzed) {
        a.buzzed = false
      }

      const { pathname: path, backTarget: regBack } = stateRef.current
      const idx = activePrimaryTabIndex(path)

      if (a.locked === 'back') {
        const dest = regBack ?? resolveFallbackBack(path)
        setFeedback({ kind: 'back', progress, ready, label: dest.label })
      } else if (a.locked === 'side-menu') {
        setFeedback({ kind: 'side-menu', progress, ready, label: 'Menu' })
      } else if (a.locked === 'tab-prev' && idx > 0) {
        const target = PRIMARY_TABS[idx - 1]!
        setFeedback({ kind: 'tab-prev', progress, ready, label: target.label, tabTo: target.to })
      } else if (a.locked === 'tab-next' && idx >= 0 && idx < PRIMARY_TABS.length - 1) {
        const target = PRIMARY_TABS[idx + 1]!
        setFeedback({ kind: 'tab-next', progress, ready, label: target.label, tabTo: target.to })
      }
    }

    const onTouchEnd = () => {
      const a = activeRef.current
      if (!a.tracking) return
      a.tracking = false
      const locked = a.locked
      a.locked = null

      const dx = a.lastX - a.startX
      const elapsed = Math.max(1, performance.now() - a.startTime)
      const directional = locked === 'tab-next' ? Math.max(0, -dx) : Math.max(0, dx)
      const velocity = directional / elapsed
      const commit = directional >= COMMIT_PX || (directional >= 34 && velocity >= VELOCITY_COMMIT)

      setFeedback(null)
      if (!commit || !locked || locked === 'vertical') return

      const { pathname: path, backTarget: regBack } = stateRef.current
      if (locked === 'side-menu') {
        openSideMenu()
      } else if (locked === 'back') {
        const historyIdx = typeof window.history.state?.idx === 'number' ? window.history.state.idx : 0
        if (historyIdx > 0) {
          navigate(-1)
        } else {
          const fallback = regBack ?? resolveFallbackBack(path)
          navigate(fallback.to)
        }
      } else if (locked === 'tab-prev') {
        const idx = activePrimaryTabIndex(path)
        if (idx > 0) navigate(PRIMARY_TABS[idx - 1]!.to)
      } else if (locked === 'tab-next') {
        const idx = activePrimaryTabIndex(path)
        if (idx >= 0 && idx < PRIMARY_TABS.length - 1) navigate(PRIMARY_TABS[idx + 1]!.to)
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchEnd, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [navigate, openSideMenu])

  if (!feedback || feedback.progress < 0.08) return null

  const fromRight = feedback.kind === 'tab-next'
  const clamped = Math.min(1, feedback.progress)
  const slidePx = Math.round(clamped * 28)
  const TabIcon = feedback.tabTo ? TAB_ICONS[feedback.tabTo] : null

  return (
    <div
      aria-hidden="true"
      data-swipe-indicator={feedback.kind}
      className={`pointer-events-none fixed top-1/2 z-40 -translate-y-1/2 md:hidden ${
        fromRight ? 'right-0 pr-2' : 'left-0 pl-2'
      }`}
    >
      <div
        className={`flex items-center gap-2 rounded-full border px-3.5 py-2.5 text-sm font-semibold shadow-[var(--pk-shadow-phone)] backdrop-blur-xl transition-[background-color,color,border-color] duration-150 ${
          feedback.ready
            ? 'border-accent bg-ball text-ink'
            : 'border-line bg-surface/95 text-text'
        }`}
        style={{
          opacity: Math.min(1, clamped * 1.35),
          transform: `translate3d(${fromRight ? -slidePx : slidePx}px, 0, 0) scale(${0.92 + clamped * 0.08})`,
        }}
      >
        {feedback.kind === 'back' && <ChevronLeft className="size-4 shrink-0" />}
        {feedback.kind === 'side-menu' && <Menu className="size-4 shrink-0" />}
        {feedback.kind === 'tab-prev' && <ChevronLeft className="size-4 shrink-0" />}
        {TabIcon && <TabIcon active={feedback.ready} className="size-4 shrink-0" />}
        <span className="max-w-[7.5rem] truncate">{feedback.label}</span>
        {feedback.kind === 'tab-next' && <ChevronRight className="size-4 shrink-0" />}
      </div>
    </div>
  )
}
