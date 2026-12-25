import { Suspense, useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LoadError } from '../components/LoadError'
import { FloatingPillDock } from '../components/nav/FloatingPillDock'
import { SideMenuDrawer } from '../components/nav/SideMenuDrawer'
import { SwipeGestureLayer } from '../components/nav/SwipeGestureLayer'
import { ThumbSearchSheet } from '../components/nav/ThumbSearchSheet'
import { PageSkeleton } from '../ui'
import { SyncIndicator } from '../ui/SyncIndicator'
import { MobileNavProvider, useMobileNav } from './navContext'
import { takePendingJoin } from './pendingJoin'

function AppFrame() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { condensed } = useMobileNav()

  // A join link opened before signing in resumes once someone is signed in.
  useEffect(() => {
    const code = takePendingJoin()
    if (code) navigate(`/join/${encodeURIComponent(code)}`, { replace: true })
  }, [navigate])

  return (
    <div className="min-h-dvh bg-page md:pl-[5.75rem]" data-nav-condensed={condensed ? 'true' : undefined}>
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] md:max-w-[780px] lg:max-w-[1160px] lg:px-8">
        <div className="flex justify-end empty:hidden">
          <SyncIndicator />
        </div>
        <main className="flex-1 pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:pb-20">
          <LoadError resetKey={pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </LoadError>
        </main>
      </div>

      <SwipeGestureLayer />
      <FloatingPillDock />
      <ThumbSearchSheet />
      <SideMenuDrawer />
    </div>
  )
}

/**
 * App frame: floating sculpted pill dock + thumb search + morphing menu + gestures on phones;
 * clean left rail from 768px.
 */
export function AppLayout() {
  return (
    <MobileNavProvider>
      <AppFrame />
    </MobileNavProvider>
  )
}
