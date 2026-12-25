import { ChevronLeft, Menu, Search } from 'lucide-react'
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMobileNav } from '../app/navContext'

/**
 * Top of every screen: optional back link, the one h1, an optional action. Clear of the notch.
 * Feature 5 — Collapsing title: as the large h1 scrolls past the top viewport, a frosted compact
 * header docks cleanly at the top (using a non-h1 label to preserve the single-h1 invariant).
 */
export function PageHeader({ title, back, action, status }: { title: string; back?: { to: string; label: string }; action?: ReactNode; status?: ReactNode }) {
  const { inAppShell, openSideMenu, openSearch, setHeaderCollapsed, registerBackTarget } = useMobileNav()
  const navigate = useNavigate()
  const h1Ref = useRef<HTMLHeadingElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [mountedBar, setMountedBar] = useState(false)
  const backTo = back?.to
  const backLabel = back?.label

  // Register explicit back destination for Feature 10 (Swipe back anywhere).
  useEffect(() => {
    if (!inAppShell) return
    registerBackTarget(backTo && backLabel ? { to: backTo, label: backLabel } : null)
    return () => registerBackTarget(null)
  }, [inAppShell, backTo, backLabel, registerBackTarget])

  // Track whether the large title has scrolled above the viewport.
  useEffect(() => {
    const el = h1Ref.current
    if (!el) return

    let raf = 0
    const check = () => {
      raf = 0
      const y = window.scrollY
      if (y < 28) {
        setCollapsed(false)
        return
      }
      const rect = el.getBoundingClientRect()
      // Ignore unmeasured jsdom zero-rects so tests never see a phantom sticky bar.
      if (rect.width === 0 && rect.height === 0) {
        setCollapsed(false)
        return
      }
      setCollapsed(rect.bottom <= 44)
    }

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(check)
    }

    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(() => onScroll(), { rootMargin: '-40px 0px 0px 0px', threshold: 0 })
      io.observe(el)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      io?.disconnect()
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [title])

  // Sync collapsed state into MobileNavContext for sticky sub-headers (e.g. /me quick-jump).
  useEffect(() => {
    if (!inAppShell) return
    setHeaderCollapsed(collapsed)
    return () => setHeaderCollapsed(false)
  }, [inAppShell, collapsed, setHeaderCollapsed])

  // Keep the compact bar mounted briefly during exit transition, unmounted completely at rest.
  useEffect(() => {
    if (collapsed) {
      setMountedBar(true)
      return
    }
    const t = window.setTimeout(() => setMountedBar(false), 210)
    return () => window.clearTimeout(t)
  }, [collapsed])

  const showMenuInStatusRow = inAppShell && !back && !!status
  const showInlineMenu = inAppShell && !back && !status

  return (
    <>
      {mountedBar && (
        <div
          data-collapsed-header=""
          data-state={collapsed ? 'open' : 'closing'}
          aria-hidden={!collapsed || undefined}
          className={`pk-collapsed-header fixed inset-x-0 top-0 z-20 border-b border-line/75 bg-page/88 pt-[env(safe-area-inset-top)] backdrop-blur-xl ${
            inAppShell ? 'md:left-[5.75rem]' : ''
          }`}
        >
          <div className="mx-auto flex h-[3.25rem] max-w-[560px] items-center gap-2 px-3 md:max-w-[780px] lg:max-w-[1160px] lg:px-8">
            {back ? (
              <button
                type="button"
                tabIndex={collapsed ? 0 : -1}
                aria-label="Go back"
                onClick={() => navigate(back.to)}
                className="pressable inline-grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
              >
                <ChevronLeft className="size-5" aria-hidden />
              </button>
            ) : inAppShell ? (
              <button
                type="button"
                tabIndex={collapsed ? 0 : -1}
                aria-label="Open side menu"
                onClick={openSideMenu}
                className="pressable inline-grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text md:invisible"
              >
                <Menu className="size-5" aria-hidden />
              </button>
            ) : (
              <span className="size-11 shrink-0" aria-hidden />
            )}

            <button
              type="button"
              tabIndex={collapsed ? 0 : -1}
              aria-label={`Scroll to top of ${title}`}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="pressable inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full px-2 text-center text-[0.9375rem] font-semibold tracking-[-0.01em] text-text"
            >
              <span aria-hidden="true" className="truncate">{title}</span>
            </button>

            {inAppShell ? (
              <button
                type="button"
                tabIndex={collapsed ? 0 : -1}
                aria-label="Quick search"
                onClick={() => openSearch(false)}
                className="pressable inline-grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
              >
                <Search className="size-5" aria-hidden />
              </button>
            ) : (
              <span className="size-11 shrink-0" aria-hidden />
            )}
          </div>
        </div>
      )}

      <header className="pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        {(back || status) && (
          <div className="-ml-2 flex min-h-11 items-center justify-between gap-2">
            {back ? (
              <Link to={back.to} viewTransition aria-label={`Back to ${back.label}`} className="pressable inline-flex min-h-11 items-center gap-1 rounded-full pr-3 pl-1 font-semibold text-muted hover:text-text">
                <ChevronLeft className="size-5" aria-hidden />
                <span aria-hidden>{back.label}</span>
              </Link>
            ) : showMenuInStatusRow ? (
              <button
                type="button"
                aria-label="Open menu"
                onClick={openSideMenu}
                className="pressable grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text md:invisible"
              >
                <Menu className="size-5" aria-hidden />
              </button>
            ) : (
              <span />
            )}
            {status}
          </div>
        )}
        <div className="mt-1 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            {showInlineMenu && (
              <button
                type="button"
                aria-label="Open menu"
                onClick={openSideMenu}
                className="pressable -ml-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text md:hidden"
              >
                <Menu className="size-5" aria-hidden />
              </button>
            )}
            <h1 ref={h1Ref} className="display min-w-0 text-[1.875rem] break-words">{title}</h1>
          </div>
          {action}
        </div>
      </header>
    </>
  )
}

/** The screen's main action, fixed cleanly above the floating pill dock (and screen bottom on tablets). */
export function ActionBar({ children }: { children: ReactNode }) {
  const { condensed } = useMobileNav()
  return (
    <div
      className={`fixed inset-x-3 z-10 rounded-[1.5rem] border border-line/85 bg-surface/94 px-4 py-2.5 shadow-[var(--pk-shadow-pill)] backdrop-blur-xl transition-[bottom] duration-200 ease-snap md:inset-x-auto md:right-0 md:bottom-0 md:left-[5.75rem] md:rounded-none md:border-x-0 md:border-b-0 md:bg-page/95 md:px-5 md:py-3 md:pb-[max(0.75rem,env(safe-area-inset-bottom))] md:shadow-none ${
        condensed ? 'bottom-[calc(5.85rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(6.75rem+env(safe-area-inset-bottom))]'
      }`}
    >
      <div className="mx-auto flex max-w-[540px] gap-2 md:max-w-[720px]">{children}</div>
    </div>
  )
}

/** Labelled text input. 16px+ so iPhones don't zoom; hint and error are announced. */
export function Field({ label, id, hint, error, className = '', ...rest }: { label: string; id: string; hint?: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="label mb-2 block">{label}</label>
      <input id={id} aria-describedby={describedBy} aria-invalid={error ? true : undefined} className="field" {...rest} />
      {hint && <p id={`${id}-hint`} className="mt-2 text-[0.8125rem] text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-2 text-[0.8125rem] font-semibold text-fault">{error}</p>}
    </div>
  )
}
