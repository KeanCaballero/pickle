import { CircleUser, House, ListOrdered, type LucideIcon, Users } from 'lucide-react'
import { Suspense, useEffect } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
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

  return (
    <div className="min-h-dvh bg-page md:pl-[5.5rem]">
      {/* List + detail screens (Groups, Rankings) use the extra width on big screens. */}
      <div className={`mx-auto flex min-h-dvh max-w-[560px] flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] md:max-w-[720px] ${/^\/(groups|rankings)/.test(pathname) ? 'lg:max-w-[1080px]' : ''}`}>
        <div className="flex justify-end empty:hidden">
          <SyncIndicator />
        </div>
        <main className="flex-1 pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-28">
          <LoadError resetKey={pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </LoadError>
        </main>
      </div>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-page/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:inset-x-auto md:top-0 md:left-0 md:w-[5.5rem] md:border-t-0 md:border-r md:pt-[max(1rem,env(safe-area-inset-top))]"
      >
        <ul className="mx-auto grid max-w-[560px] grid-cols-5 md:flex md:max-w-none md:flex-col md:gap-1">
          {TABS.map(({ to, label, icon: Icon }) => {
            const on = current === to
            return (
              <li key={to}>
                <Link
                  to={to}
                  viewTransition
                  aria-current={on ? 'page' : undefined}
                  className={`pressable flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${on ? 'text-text' : 'text-muted hover:text-text'}`}
                >
                  <Icon className={`size-6 ${on ? 'text-accent' : ''}`} aria-hidden />
                  {label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
