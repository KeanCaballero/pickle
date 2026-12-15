import { AppSkeleton, ToastProvider } from '../ui'
import { lazy } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { SyncProvider } from '../sync/SyncProvider'
import { AppLayout } from './AppLayout'
import { SessionProvider, useSession } from './session'

// Everything except the landing page: session, sync and the app's pages.
// Loaded on first visit to any app route; each page is its own chunk, and
// the service worker precaches them all so they open offline.
const AlertsGuidePage = lazy(() => import('../pages/AlertsGuidePage').then((m) => ({ default: m.AlertsGuidePage })))
const CreateProfilePage = lazy(() => import('../pages/CreateProfilePage').then((m) => ({ default: m.CreateProfilePage })))
const ActivityPage = lazy(() => import('../pages/ActivityPage').then((m) => ({ default: m.ActivityPage })))
const InboxPage = lazy(() => import('../pages/InboxPage').then((m) => ({ default: m.InboxPage })))
const HomePage = lazy(() => import('../pages/HomePage').then((m) => ({ default: m.HomePage })))
const LoginPage = lazy(() => import('../pages/LoginPage').then((m) => ({ default: m.LoginPage })))
const MatchDetailPage = lazy(() => import('../pages/MatchDetailPage').then((m) => ({ default: m.MatchDetailPage })))
const MatchesPage = lazy(() => import('../pages/MatchesPage').then((m) => ({ default: m.MatchesPage })))
const GroupPage = lazy(() => import('../pages/GroupPage').then((m) => ({ default: m.GroupPage })))
const PickTeamsPage = lazy(() => import('../pages/NewMatchPage').then((m) => ({ default: m.PickTeamsPage })))
const RoulettePage = lazy(() => import('../pages/RoulettePage').then((m) => ({ default: m.RoulettePage })))
const AdminPage = lazy(() => import('../pages/AdminPage').then((m) => ({ default: m.AdminPage })))
const PlayerProfilePage = lazy(() => import('../pages/PlayerProfilePage').then((m) => ({ default: m.PlayerProfilePage })))
const GroupsSplit = lazy(() => import('./GroupsSplit').then((m) => ({ default: m.GroupsSplit })))
const GroupsIndex = lazy(() => import('./GroupsSplit').then((m) => ({ default: m.GroupsIndex })))
const ProfilePage = lazy(() => import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const ProfilesPage = lazy(() => import('../pages/ProfilesPage').then((m) => ({ default: m.ProfilesPage })))
const RankingsPage = lazy(() => import('../pages/RankingsPage').then((m) => ({ default: m.RankingsPage })))
const NewTournamentPage = lazy(() => import('../pages/NewTournamentPage').then((m) => ({ default: m.NewTournamentPage })))
const JoinPage = lazy(() => import('../pages/JoinPage').then((m) => ({ default: m.JoinPage })))
const GamePage = lazy(() => import('../pages/GamePage').then((m) => ({ default: m.GamePage })))
const GameFormPage = lazy(() => import('../pages/GameFormPage').then((m) => ({ default: m.GameFormPage })))
const TournamentPage = lazy(() => import('../pages/TournamentPage').then((m) => ({ default: m.TournamentPage })))
const TournamentWatchPage = lazy(() => import('../pages/TournamentWatchPage').then((m) => ({ default: m.TournamentWatchPage })))
const ScorePage = lazy(() => import('../pages/ScorePage').then((m) => ({ default: m.ScorePage })))

/** Old URLs (saved links, push alerts) keep working: same query and hash, new path. */
function MovedTo({ to }: { to: string }) {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: to, search, hash }} replace />
}

function RequireSession() {
  const { playerId, player } = useSession()
  const location = useLocation()
  if (!playerId || player === null) return <Navigate to="/profiles" replace state={{ from: location }} />
  if (player === undefined) return <AppSkeleton /> // loading from IndexedDB
  return <Outlet />
}

/** Your own player page is Me. */
function OwnProfileToMe() {
  const { id } = useParams()
  const { playerId } = useSession()
  return id && id === playerId ? <Navigate to="/me" replace /> : <PlayerProfilePage />
}

export default function AppShell() {
  return (
    <SessionProvider>
      <SyncProvider>
        <ToastProvider>
        <Routes>
          <Route path="/profiles" element={<ProfilesPage />} />
          <Route path="/alerts" element={<AlertsGuidePage />} />
          <Route path="/create-profile" element={<CreateProfilePage />} />
          <Route path="/login/:playerId" element={<LoginPage />} />
          <Route path="/join/:code" element={<JoinPage />} />
          <Route path="/watch/tournament/:id" element={<TournamentWatchPage />} />
          <Route element={<RequireSession />}>
            <Route path="/matches/:id/score" element={<ScorePage />} />
            <Route element={<AppLayout />}>
              <Route path="/home" element={<HomePage />} />
              <Route path="/play" element={<RoulettePage />} />
              <Route path="/play/pick" element={<PickTeamsPage />} />
              <Route path="/matches" element={<MatchesPage />} />
              <Route path="/matches/new" element={<MovedTo to="/play" />} />
              <Route path="/matches/new/pick" element={<MovedTo to="/play/pick" />} />
              <Route path="/matches/:id" element={<MatchDetailPage />} />
              <Route element={<GroupsSplit />}>
                <Route path="/groups" element={<GroupsIndex />} />
                <Route path="/groups/:id" element={<GroupPage />} />
                </Route>
              <Route path="/players" element={<MovedTo to="/groups" />} />
              <Route path="/groups/:id/tournaments/new" element={<NewTournamentPage />} />
              <Route path="/tournaments/:id" element={<TournamentPage />} />
              <Route path="/groups/:id/games/new" element={<GameFormPage mode="new" />} />
              <Route path="/games/:id" element={<GamePage />} />
              <Route path="/games/:id/edit" element={<GameFormPage mode="edit" />} />
              <Route path="/players/:id" element={<OwnProfileToMe />} />
              <Route path="/rankings" element={<RankingsPage />} />
              <Route path="/me" element={<ProfilePage />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/inbox" element={<InboxPage />} />
              <Route path="/profile" element={<MovedTo to="/me" />} />
              <Route path="/admin" element={<AdminPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ToastProvider>
      </SyncProvider>
    </SessionProvider>
  )
}
