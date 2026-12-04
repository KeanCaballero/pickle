import { Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLeague } from '../app/league'
import { InviteCard, JoinGroupCard } from '../app/membership'
import { Avatar } from '../components/Avatar'

export function PlayersPage() {
  const [q, setQ] = useState('')
  const league = useLeague()
  if (!league) return null
  const shown = [...league.players]
    .sort((a, b) => a.display_name.localeCompare(b.display_name))
    .filter((p) => p.display_name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div>
      <h1 className="display text-6xl">Players</h1>
      <InviteCard />
      <JoinGroupCard reason="Join your group to see everyone who plays." />
      <div className="relative mt-5">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <label htmlFor="q" className="sr-only">Search players</label>
        <input id="q" className="field pl-12" placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="mt-4 flex flex-col gap-2">
        {shown.map((p) => {
          const rec = league.recordOf(p.id)
          return (
            <li key={p.id}>
              <Link to={`/players/${p.id}`} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 hover:bg-raised">
                <Avatar avatar={p.avatar} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold uppercase">{p.display_name}</span>
                  <span className="numeric text-sm text-muted">{rec.games ? `${rec.wins}–${rec.losses}` : 'No games yet'}</span>
                </span>
                <span className="display numeric text-3xl">{league.ratingOf(p.id)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      {league.players.length > 0 && shown.length === 0 && <p className="mt-6 text-muted">No player matches “{q}”.</p>}
    </div>
  )
}
