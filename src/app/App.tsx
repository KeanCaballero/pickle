import { lazy, Suspense } from 'react'
import { AppSkeleton } from '../ui'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AlertBanner } from '../components/AlertBanner'
import { DemoBanner } from '../components/DemoBanner'
import { LoadError } from '../components/LoadError'
import { PwaUpdate } from '../components/UpdateBar'

// The landing page and the app shell each load in their own chunks.
const LandingPage = lazy(() => import('../pages/LandingPage').then((m) => ({ default: m.LandingPage })))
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
