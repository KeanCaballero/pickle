import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { DemoBanner } from '../components/DemoBanner'
import { PwaUpdate } from '../components/UpdateBar'
import { CreateProfilePage } from '../pages/CreateProfilePage'
import { HomePage } from '../pages/HomePage'
import { LandingPage } from '../pages/LandingPage'
import { LoginPage } from '../pages/LoginPage'
import { MatchDetailPage } from '../pages/MatchDetailPage'
import { MatchesPage } from '../pages/MatchesPage'
import { GroupPage } from '../pages/GroupPage'
import { NewMatchPage } from '../pages/NewMatchPage'
import { PlayerProfilePage } from '../pages/PlayerProfilePage'
import { PlayersPage } from '../pages/PlayersPage'
import { ProfilePage } from '../pages/ProfilePage'
import { ProfilesPage } from '../pages/ProfilesPage'
import { RankingsPage } from '../pages/RankingsPage'
import { ScorePage } from '../pages/ScorePage'
import { AppLayout } from './AppLayout'
import { SyncProvider } from '../sync/SyncProvider'
import { SessionProvider, useSession } from './session'

function RequireSession() {
  const { playerId, player } = useSession()
  const location = useLocation()
  if (!playerId || player === null) return <Navigate to="/profiles" replace state={{ from: location }} />
  if (player === undefined) return null // loading from IndexedDB
  return <Outlet />
}

export function AppRoutes() {
  return (
    <SessionProvider>
      <SyncProvider>
      <DemoBanner />
      <PwaUpdate />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/profiles" element={<ProfilesPage />} />
        <Route path="/create-profile" element={<CreateProfilePage />} />
        <Route path="/login/:playerId" element={<LoginPage />} />
        <Route element={<RequireSession />}>
          <Route path="/matches/:id/score" element={<ScorePage />} />
          <Route element={<AppLayout />}>
            <Route path="/home" element={<HomePage />} />
            <Route path="/matches" element={<MatchesPage />} />
            <Route path="/matches/new" element={<NewMatchPage />} />
            <Route path="/matches/:id" element={<MatchDetailPage />} />
            <Route path="/players" element={<PlayersPage />} />
            <Route path="/groups/:id" element={<GroupPage />} />
            <Route path="/players/:id" element={<PlayerProfilePage />} />
            <Route path="/rankings" element={<RankingsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </SyncProvider>
    </SessionProvider>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
