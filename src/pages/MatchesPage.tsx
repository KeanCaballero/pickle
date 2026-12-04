import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePlayersById } from '../app/hooks'
import { useSession } from '../app/session'
import { MatchCard } from '../components/MatchCard'
import { listMatches } from '../db/repo'
import { db } from '../db/schema'

export function MatchesPage() {
  const players = usePlayersById()
  const { playerId } = useSession()
  const data = useLiveQuery(async () => {
    const matches = (await listMatches(db)).filter((m) => m.status !== 'cancelled')
    const roster = await db.match_players.toArray()
    return { matches, roster }
  }, [])

  const live = data?.matches.filter((m) => m.status !== 'completed') ?? []
  const done = data?.matches.filter((m) => m.status === 'completed') ?? []
  const rosterOf = (id: string) => data?.roster.filter((r) => r.match_id === id) ?? []

  return (
    <div>
      <div className="flex items-end justify-between">
        <h1 className="display text-6xl">Matches</h1>
        <Link to="/matches/new" className="btn btn-primary min-h-11 px-4">
          <Plus className="size-5" aria-hidden /> New
        </Link>
      </div>

      {data && data.matches.length === 0 && (
        <div className="mt-8 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
          <p className="font-semibold">No matches yet.</p>
          <p className="mt-1 text-sm text-muted">Start one and every rally gets saved here.</p>
          <Link to="/matches/new" className="btn btn-light mt-4">Start a match</Link>
        </div>
      )}

      {live.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-paddle">Live now</h2>
          <ul className="flex flex-col gap-2">
            {live.map((m) => <li key={m.id}><MatchCard match={m} roster={rosterOf(m.id)} players={players} meId={playerId} /></li>)}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-muted">History</h2>
          <ul className="flex flex-col gap-2">
            {done.map((m) => <li key={m.id}><MatchCard match={m} roster={rosterOf(m.id)} players={players} meId={playerId} /></li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
