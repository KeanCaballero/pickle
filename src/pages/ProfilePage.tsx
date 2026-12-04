import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'

export function ProfilePage() {
  const { player, signOut } = useSession()
  const navigate = useNavigate()
  if (!player) return null
  return (
    <div className="flex flex-col items-center pt-6 text-center">
      <Avatar avatar={player.avatar} size="xl" />
      <h1 className="display mt-5 text-6xl">{player.display_name}</h1>
      <p className="mt-2 text-sm text-muted">Playing since {new Date(player.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
      <button className="btn btn-ghost mt-10" onClick={async () => { await auth.signOut(); signOut(); navigate('/profiles', { replace: true }) }}>
        <LogOut className="size-5" aria-hidden /> Switch player
      </button>
    </div>
  )
}
