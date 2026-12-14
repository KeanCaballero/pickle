import { lazy, Suspense } from 'react'
import { AppSkeleton } from '../ui'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AlertBanner } from '../components/AlertBanner'
import { DemoBanner } from '../components/DemoBanner'
import { PwaUpdate } from '../components/UpdateBar'
import { LandingPage } from '../pages/LandingPage'

// The landing page loads on its own; the app (session, sync, pages) is a separate chunk.
const AppShell = lazy(() => import('./AppShell'))

export function AppRoutes() {
  return (
    <>
      <DemoBanner />
      <PwaUpdate />
      <AlertBanner />
      <Suspense fallback={<AppSkeleton />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="*" element={<AppShell />} />
        </Routes>
      </Suspense>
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
