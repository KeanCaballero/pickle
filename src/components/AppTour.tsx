import { ArrowLeft, ArrowRight, BookOpen, Check, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMobileNav } from '../app/navContext'
import { useSession } from '../app/session'
import { TOUR_REPLAY_EVENT, triggerWelcomeTourReplay } from '../app/tourEvents'
import { APP_TOUR_STEPS, markAppTourSeen } from '../domain/onboarding'
import { buzz } from '../lib/vibration'

function findVisibleTarget(selector: string): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector))
  for (const el of candidates) {
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      return el
    }
  }
  return null
}

/**
 * Interactive 6-step Live Spotlight App Tour (mobile-first, Dark + Light Mode).
 * Highlights real PICKLE controls with a cutout spotlight ring and a viewport-clamped
 * floating coachmark that never clips on 360px–430px phones or desktop.
 */
export function AppTour() {
  const { playerId } = useSession()
  const { closeOverlay } = useMobileNav()
  const location = useLocation()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const pendingOpenRef = useRef(false)
  const pathnameRef = useRef(location.pathname)
  pathnameRef.current = location.pathname
  const [cardHeight, setCardHeight] = useState(296)

  const currentStep = APP_TOUR_STEPS[stepIndex] ?? APP_TOUR_STEPS[0]!

  const markSeen = useCallback(() => {
    if (!playerId) return
    try {
      markAppTourSeen(playerId)
    } catch {
      // Ignore storage quota errors
    }
  }, [playerId])

  const closeTour = useCallback(() => {
    setOpen(false)
    setRect(null)
    markSeen()
  }, [markSeen])

  // Listen for manual launch/replay (? button, Quick Start, Side Menu, Me -> Settings, Welcome Tour)
  useEffect(() => {
    const onReplay = () => {
      closeOverlay()
      if (pathnameRef.current !== '/home') {
        pendingOpenRef.current = true
        navigate('/home')
      } else {
        setStepIndex(0)
        setOpen(true)
      }
    }
    window.addEventListener(TOUR_REPLAY_EVENT, onReplay)
    return () => {
      window.removeEventListener(TOUR_REPLAY_EVENT, onReplay)
    }
  }, [navigate, closeOverlay])

  // Complete deferred launch once navigation to /home settles
  useEffect(() => {
    if (location.pathname !== '/home' || !pendingOpenRef.current) return
    pendingOpenRef.current = false
    const timer = window.setTimeout(() => {
      setStepIndex(0)
      setOpen(true)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [location.pathname])

  // Track & measure spotlight target element
  useEffect(() => {
    if (!open) return

    const measure = () => {
      const target = findVisibleTarget(currentStep.selector)
      if (!target) {
        setRect(null)
        return
      }
      setRect(target.getBoundingClientRect())
    }

    const target = findVisibleTarget(currentStep.selector)
    if (target) {
      const targetRect = target.getBoundingClientRect()
      const vh = window.innerHeight
      // Only scroll if target is outside the comfortable central viewport band
      if (targetRect.top < 72 || targetRect.bottom > vh - 72) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }

    measure()
    const t1 = window.setTimeout(measure, 120)
    const t2 = window.setTimeout(measure, 360)

    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTour()
      } else if (e.key === 'ArrowRight') {
        setStepIndex((i) => Math.min(APP_TOUR_STEPS.length - 1, i + 1))
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', onKey)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, currentStep.selector, closeTour])

  // Measure real coachmark height after each step renders so clamping never clips buttons
  useLayoutEffect(() => {
    if (!open || !cardRef.current) return
    const h = cardRef.current.getBoundingClientRect().height
    if (h > 0 && Math.abs(h - cardHeight) > 2) {
      setCardHeight(Math.ceil(h))
    }
  }, [open, stepIndex, cardHeight])

  if (!open) return null

  const vw = typeof window !== 'undefined' ? window.innerWidth : 375
  const vh = typeof window !== 'undefined' ? window.innerHeight : 812
  const pad = 6
  const margin = 14
  const gap = 14
  const cardWidth = Math.min(372, vw - margin * 2)
  const safeHeight = Math.min(cardHeight, vh - margin * 2)

  // Clamp spotlight rect inside viewport so tall sections (like home-overview) stay clean
  const clampedRect = rect
    ? {
        top: Math.max(6, rect.top - pad),
        left: Math.max(6, rect.left - pad),
        right: Math.min(vw - 6, rect.right + pad),
        bottom: Math.min(vh - 6, rect.bottom + pad),
      }
    : null

  const spotWidth = clampedRect ? Math.max(0, clampedRect.right - clampedRect.left) : 0
  const spotHeight = clampedRect ? Math.max(0, clampedRect.bottom - clampedRect.top) : 0
  const hasVisibleSpot = clampedRect !== null && spotWidth > 8 && spotHeight > 8

  let cardStyle: CSSProperties
  if (hasVisibleSpot && clampedRect) {
    const isTallSidebar = spotHeight > vh * 0.45 && spotWidth < vw * 0.45
    const spaceRight = vw - clampedRect.right
    const spaceLeft = clampedRect.left
    const spaceBelow = vh - clampedRect.bottom
    const spaceAbove = clampedRect.top

    const clampTop = (t: number) => Math.max(margin, Math.min(vh - safeHeight - margin, t))
    const clampLeft = (l: number) => Math.max(margin, Math.min(vw - cardWidth - margin, l))

    if (isTallSidebar && spaceRight >= cardWidth + gap + margin) {
      cardStyle = {
        top: clampTop(clampedRect.top + 32),
        left: clampLeft(clampedRect.right + gap),
        width: cardWidth,
      }
    } else if (isTallSidebar && spaceLeft >= cardWidth + gap + margin) {
      cardStyle = {
        top: clampTop(clampedRect.top + 32),
        left: clampLeft(clampedRect.left - gap - cardWidth),
        width: cardWidth,
      }
    } else if (spaceBelow >= safeHeight + gap + margin) {
      const idealLeft = clampedRect.left + spotWidth / 2 - cardWidth / 2
      cardStyle = {
        top: clampTop(clampedRect.bottom + gap),
        left: clampLeft(idealLeft),
        width: cardWidth,
      }
    } else if (spaceAbove >= safeHeight + gap + margin) {
      const idealLeft = clampedRect.left + spotWidth / 2 - cardWidth / 2
      cardStyle = {
        top: clampTop(clampedRect.top - gap - safeHeight),
        left: clampLeft(idealLeft),
        width: cardWidth,
      }
    } else if (spaceRight >= cardWidth + gap + margin) {
      cardStyle = {
        top: clampTop(clampedRect.top + spotHeight / 2 - safeHeight / 2),
        left: clampLeft(clampedRect.right + gap),
        width: cardWidth,
      }
    } else {
      cardStyle = {
        top: clampTop((vh - safeHeight) / 2),
        left: clampLeft((vw - cardWidth) / 2),
        width: cardWidth,
      }
    }
  } else {
    cardStyle = {
      top: Math.max(margin, Math.round((vh - safeHeight) / 2)),
      left: Math.max(margin, Math.round((vw - cardWidth) / 2)),
      width: cardWidth,
    }
  }

  const isLast = stepIndex === APP_TOUR_STEPS.length - 1

  const openWelcomeSlides = () => {
    closeTour()
    window.setTimeout(() => triggerWelcomeTourReplay(), 140)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PICKLE interactive tutorial"
      className="fixed inset-0 z-[60]"
    >
      {/* Dimmed backdrop when no spotlight rect is found */}
      {!hasVisibleSpot && (
        <div
          aria-hidden="true"
          className="pk-scrim fixed inset-0 bg-black/62 backdrop-blur-[2px]"
          onClick={closeTour}
        />
      )}

      {/* Spotlight Cutout Ring */}
      {hasVisibleSpot && clampedRect && (
        <div
          aria-hidden="true"
          className="pk-tour-ring pointer-events-none fixed rounded-[1.125rem] ring-2 ring-accent"
          style={{
            top: clampedRect.top,
            left: clampedRect.left,
            width: spotWidth,
            height: spotHeight,
            boxShadow: '0 0 0 9999px rgb(9 12 10 / 0.64)',
          }}
        />
      )}

      {/* Clickable backdrop catch layer */}
      <button
        type="button"
        aria-label="Close tutorial"
        onClick={closeTour}
        className="fixed inset-0 cursor-default bg-transparent"
      />

      {/* Floating Coachmark Card */}
      <div
        ref={cardRef}
        key={currentStep.id}
        style={cardStyle}
        className="pk-tour-card fixed z-10 max-h-[calc(100dvh-1.75rem)] overflow-y-auto rounded-[1.5rem] border border-line bg-surface p-4 text-text shadow-[var(--pk-shadow-phone)]"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-[0.75rem] font-semibold text-accent">
            <Sparkles className="size-3.5 shrink-0" aria-hidden />
            {currentStep.badge}
          </span>
          <button
            type="button"
            onClick={closeTour}
            aria-label="Skip tutorial"
            className="pressable -mt-1 -mr-1 inline-grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <h2 className="display mt-2 text-[1.125rem] font-bold tracking-tight text-text">
          {currentStep.title}
        </h2>
        <p className="mt-1.5 text-[0.875rem] leading-relaxed text-muted">
          {currentStep.body}
        </p>

        <p className="mt-3 rounded-2xl border border-line/70 bg-page/75 px-3 py-2.5 text-[0.8125rem] leading-snug text-text">
          <strong className="font-bold text-accent">Tip:</strong> {currentStep.tip}
        </p>

        {/* Progress Dots + Navigation Controls */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {APP_TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ease-snap ${
                  idx === stepIndex ? 'w-6 bg-accent' : 'w-1.5 bg-line'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => {
                  buzz(6)
                  setStepIndex((i) => Math.max(0, i - 1))
                }}
                className="pressable inline-flex min-h-11 items-center gap-1 rounded-full bg-raised px-3.5 text-sm font-semibold text-text hover:brightness-110"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={closeTour}
                className="pressable inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-semibold text-muted hover:bg-raised hover:text-text"
              >
                Skip
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                buzz(8)
                if (isLast) {
                  closeTour()
                } else {
                  setStepIndex((i) => Math.min(APP_TOUR_STEPS.length - 1, i + 1))
                }
              }}
              className="pk-btn-primary pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ball px-4 text-sm font-bold text-ink hover:bg-ball-deep"
            >
              {isLast ? (
                <>
                  <Check className="size-4" aria-hidden />
                  Got it!
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quick switch to the 3-slide Welcome Tour */}
        <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5 text-xs text-muted">
          <span>Want the 3-slide overview?</span>
          <button
            type="button"
            onClick={openWelcomeSlides}
            className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold text-accent hover:bg-raised"
          >
            <BookOpen className="size-3.5" aria-hidden />
            Welcome tour
          </button>
        </div>
      </div>
    </div>
  )
}
