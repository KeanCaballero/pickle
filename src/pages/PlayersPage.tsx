import { useLiveQuery } from 'dexie-react-hooks'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from '../components/Avatar'
import { db } from '../db/schema'

export function PlayersPage() {
  const [q, setQ] = useState('')
  const players = useLiveQuery(() => db.players.orderBy('display_name').toArray(), [], [])
  const shown = players.filter((p) => p.display_name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div>
      <h1 className="display text-6xl">Players</h1>
      <div className="relative mt-5">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <label htmlFor="q" className="sr-only">Search players</label>
        <input id="q" className="field pl-12" placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="mt-4 flex flex-col gap-2">
        {shown.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
            <Avatar avatar={p.avatar} />
            <span className="font-bold uppercase">{p.display_name}</span>
          </li>
        ))}
      </ul>
      {players.length > 0 && shown.length === 0 && <p className="mt-6 text-muted">No player matches “{q}”.</p>}
    </div>
  )
}
