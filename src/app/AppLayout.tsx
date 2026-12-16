import { CircleUser, House, Inbox, ListOrdered, type LucideIcon, Users } from 'lucide-react'
import { Suspense, useEffect } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useInbox } from './inbox'
import { takePendingJoin } from './pendingJoin'
import { PlayIcon } from '../ui/icons'
import { SyncIndicator } from '../ui/SyncIndicator'
import { PageSkeleton } from '../ui'
import { LoadError } from '../components/LoadError'

interface Tab {
  to: string
  label: string
  icon: LucideIcon | typeof PlayIcon
  /** Other paths that belong to this tab. */
  also?: RegExp
}

const TABS: Tab[] = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/play', label: 'Play', icon: PlayIcon, also: /^\/play\// },
  { to: '/groups', label: 'Groups', icon: Users, also: /^\/(groups|tournaments)\// },
  { to: '/rankings', label: 'Rankings', icon: ListOrdered, also: /^\/players\// },
  { to: '/me', label: 'Me', icon: CircleUser, also: /^\/(matches|admin)(\/|$)/ },
]

/**
 * App frame (M9): bottom tabs on phones, a left rail from 768px. Content is a
 * single column (560px phones, 720px tablets) clear of the notch and home bar.
 */
export function AppLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // A join link opened before signing in resumes once someone is signed in.
  useEffect(() => {
    const code = takePendingJoin()
    if (code) navigate(`/join/${encodeURIComponent(code)}`, { replace: true })
  }, [navigate])
  const current = TABS.find((t) => pathname === t.to || t.also?.test(pathname))?.to
  const { unread: inboxUnread } = useInbox()
  const onInbox = pathname === '/inbox' || pathname === '/activity'

  return (
    <div className="min-h-dvh bg-page md:pl-[5.75rem]">
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] md:max-w-[780px] lg:max-w-[1160px] lg:px-8">
        <div className="flex justify-end empty:hidden">
          <SyncIndicator />
        </div>
        <main className="flex-1 pb-[calc(8.5rem+env(safe-area-inset-bottom))] md:pb-20">
          <LoadError resetKey={pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </LoadError>
        </main>
      </div>
      <div
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-page/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:inset-x-auto md:top-0 md:left-0 md:flex md:w-[5.75rem] md:flex-col md:border-t-0 md:border-r md:px-2 md:pt-[max(1.25rem,env(safe-area-inset-top))] md:pb-5"
      >
        <Link
          to="/home"
          viewTransition
          aria-label="PICKLE home"
          className="mb-4 hidden min-h-11 items-center justify-center rounded-2xl transition-colors hover:bg-raised md:flex"
        >
          <span className="display text-2xl font-extrabold tracking-tight text-text">
            P<span className="text-accent">.</span>
          </span>
        </Link>
        <nav aria-label="Primary" className="md:flex md:flex-1 md:flex-col">
          <ul className="mx-auto grid max-w-[560px] grid-cols-5 md:flex md:max-w-none md:flex-1 md:flex-col md:gap-1.5">
            {TABS.map(({ to, label, icon: Icon }) => {
              const on = current === to
              return (
                <li key={to}>
                  <Link
                    to={to}
                    viewTransition
                    aria-current={on ? 'page' : undefined}
                    className={`pk-nav-tab pressable flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold md:min-h-14 md:rounded-2xl ${
                      on ? 'text-text md:bg-raised md:shadow-[var(--pk-shadow)]' : 'text-muted hover:text-text md:hover:bg-surface'
                    }`}
                  >
                    <Icon className={`pk-nav-ico size-6 ${on ? 'text-accent' : ''}`} aria-hidden />
                    {label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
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
      </div>
    </div>
  )
}
