import { LogOut, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useIsAdmin } from '../app/admin'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { AlertsSettings } from '../components/AlertsSettings'
import { Avatar } from '../components/Avatar'
import { ChampionBadge } from '../components/TournamentBits'
import { turnOffAlerts } from '../lib/push'

export function ProfilePage() {
  const { player, signOut } = useSession()
  const navigate = useNavigate()
  const admin = useIsAdmin()
  if (!player) return null
  return (
    <div className="flex flex-col items-center pt-6 text-center">
      <Avatar avatar={player.avatar} size="xl" />
      <h1 className="display mt-5 text-6xl">{player.display_name}</h1>
      <p className="mt-2 text-sm text-muted">Playing since {new Date(player.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
      <ChampionBadge playerId={player.id} />
      <AlertsSettings />
      {admin && (
        <Link to="/admin" className="btn btn-light mt-10">
          <ShieldCheck className="size-5" aria-hidden /> Admin
        </Link>
      )}
      <button className={`btn btn-ghost ${admin ? 'mt-3' : 'mt-10'}`} onClick={async () => { await turnOffAlerts(); await auth.signOut(); signOut(); navigate('/profiles', { replace: true }) }}>
        <LogOut className="size-5" aria-hidden /> Switch player
      </button>
    </div>
  )
}
