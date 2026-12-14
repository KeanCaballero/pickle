import { History, LogOut, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useIsAdmin } from '../app/admin'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { AlertsSettings } from '../components/AlertsSettings'
import { Avatar } from '../components/Avatar'
import { ChampionBadge } from '../components/TournamentBits'
import { turnOffAlerts } from '../lib/push'
import { useTheme, type ThemePref } from '../app/theme'
import { canVibrate, useVibrationSetting } from '../lib/vibration'
import { Segmented, Switch } from '../ui'

export function ProfilePage() {
  const { player, signOut } = useSession()
  const navigate = useNavigate()
  const admin = useIsAdmin()
  const theme = useTheme()
  if (!player) return null
  return (
    <div className="flex flex-col items-center pt-6 text-center">
      <Avatar avatar={player.avatar} size="xl" />
      <h1 className="display mt-5 text-[1.875rem]">{player.display_name}</h1>
      <p className="mt-2 text-sm text-muted">Playing since {new Date(player.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
      <ChampionBadge playerId={player.id} />
      <Link to="/matches" viewTransition className="btn btn-ghost mt-6">
        <History className="size-5" aria-hidden /> Your games
      </Link>
      <AlertsSettings />
      <section aria-labelledby="appearance-title" className="mt-6 w-full max-w-md text-left">
        <h2 id="appearance-title" className="label mb-2">Appearance</h2>
        <Segmented<ThemePref> label="Appearance" value={theme.pref} onChange={theme.setPref} options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} />
      </section>
      {canVibrate() && <VibrationSetting />}
      {admin && (
        <Link to="/admin" className="btn btn-ghost mt-10">
          <ShieldCheck className="size-5" aria-hidden /> Admin
        </Link>
      )}
      <button className={`btn btn-ghost ${admin ? 'mt-3' : 'mt-10'}`} onClick={async () => { await turnOffAlerts(); await auth.signOut(); signOut(); navigate('/profiles', { replace: true }) }}>
        <LogOut className="size-5" aria-hidden /> Switch player
      </button>
    </div>
  )
}

function VibrationSetting() {
  const [on, set] = useVibrationSetting()
  return (
    <section aria-labelledby="vibration-title" className="mt-6 w-full max-w-md text-left">
      <h2 id="vibration-title" className="label mb-2">Vibration</h2>
      <Switch label="Vibrate on each point" hint="A short buzz when you tap a score" checked={on} onChange={set} />
    </section>
  )
}
