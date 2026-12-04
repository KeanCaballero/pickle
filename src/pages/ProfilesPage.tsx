import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { Logo } from '../components/Logo'
import { db } from '../db/schema'

export function ProfilesPage() {
  const players = useLiveQuery(() => db.players.orderBy('display_name').toArray(), [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pt-5 pb-10">
      <Link to="/" aria-label="PICKLE home">
        <Logo />
      </Link>
      <h1 className="display mt-10 text-[clamp(3.5rem,17vw,6rem)]">Who's playing?</h1>
      <p className="mt-3 text-muted">Pick your profile to continue.</p>

      {players && players.length === 0 && (
        <div className="mt-10 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
          <p className="font-semibold">No players yet.</p>
          <p className="mt-1 text-sm text-muted">Create the first profile, then share the join code with your group.</p>
        </div>
      )}

      <ul className="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {players?.map((p) => (
          <li key={p.id}>
            <Link
              to={`/login/${p.id}`}
              className="flex flex-col items-center gap-2 rounded-2xl bg-surface px-2 py-4 transition-colors hover:bg-raised"
            >
              <Avatar avatar={p.avatar} size="lg" />
              <span className="w-full truncate text-center text-sm font-bold uppercase">{p.display_name}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Link
        to="/create-profile"
        className="btn mt-8 border-2 border-dashed border-line text-chalk hover:border-ball"
      >
        <Plus className="size-5" aria-hidden /> New player
      </Link>
    </div>
  )
}
