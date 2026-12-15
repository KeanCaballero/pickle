import { lazy, Suspense } from 'react'
import { AppSkeleton } from '../ui'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AlertBanner } from '../components/AlertBanner'
import { DemoBanner } from '../components/DemoBanner'
import { LoadError } from '../components/LoadError'
import { PwaUpdate } from '../components/UpdateBar'
import { LandingPage } from '../pages/LandingPage'

// The landing page loads on its own; the app (session, sync, pages) is a separate chunk.
const AppShell = lazy(() => import('./AppShell'))

export function AppRoutes() {
  const { pathname } = useLocation()
  return (
    <>
      <DemoBanner />
      <PwaUpdate />
      <AlertBanner />
      <LoadError resetKey={pathname}>
      <Suspense fallback={<AppSkeleton />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="*" element={<AppShell />} />
        </Routes>
      </Suspense>
      </LoadError>
    </>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
