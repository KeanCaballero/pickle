import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePlayersById } from '../app/hooks'
import { useLeague } from '../app/league'
import { JoinGroupCard, JoinGroupPrompt } from '../app/membership'
import { useSession } from '../app/session'
import { MatchCard } from '../components/MatchCard'
import { listMatches } from '../db/repo'
import { db } from '../db/schema'
import { playerRecord } from '../domain/stats'

function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function HomePage() {
  const { player, playerId } = useSession()
  const players = usePlayersById()
  const league = useLeague()
  const data = useLiveQuery(async () => {
    const mine = await db.match_players.where('player_id').equals(playerId ?? '').toArray()
    const ids = new Set(mine.map((r) => r.match_id))
    const all = await listMatches(db)
    const roster = await db.match_players.toArray()
    return {
      live: all.filter((m) => m.status === 'active' || m.status === 'paused'),
      mine: all.filter((m) => ids.has(m.id) && m.status === 'completed'),
      roster,
      myTeams: new Map(mine.map((r) => [r.match_id, r.team])),
    }
  }, [playerId])

  const record = playerRecord(
    (data?.mine ?? []).flatMap((m) => {
      const myTeam = data?.myTeams.get(m.id)
      return myTeam && m.winner && m.finished_at ? [{ id: m.id, finished_at: m.finished_at, myTeam, winner: m.winner }] : []
    }),
  )
  const games = record.games
  const rosterOf = (id: string) => data?.roster.filter((r) => r.match_id === id) ?? []

  return (
    <div>
      <p className="text-sm font-semibold text-muted">
        {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      </p>
      <h1 className="display mt-2 text-[clamp(3.25rem,15vw,5.5rem)]">
        {greeting()},<br />
        {player?.display_name}.
      </h1>

      <JoinGroupPrompt />
      <JoinGroupCard />

      {data && data.live.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-paddle">Live now</h2>
          <ul className="flex flex-col gap-2">
            {data.live.map((m) => <li key={m.id}><MatchCard match={m} roster={rosterOf(m.id)} players={players} meId={playerId} /></li>)}
          </ul>
        </section>
      )}

      {data && games === 0 ? (
        <div className="mt-6 rounded-[var(--radius-panel)] bg-ball p-6 text-court">
          <p className="display text-4xl">Your first game is waiting.</p>
          <p className="mt-2 font-medium">Play a match and your record, streaks and rank start here.</p>
        </div>
      ) : (
        <>
        {league && playerId && (
          <Link to="/rankings" className="mt-6 flex items-center justify-between rounded-[var(--radius-panel)] bg-surface px-5 py-4 hover:bg-raised">
            <span>
              <span className="block text-xs font-semibold text-muted">PickleRank</span>
              <span className="text-sm font-bold">{(() => { const r = league.ranked.findIndex((x) => x.player.id === playerId); return r >= 0 ? `#${r + 1} of ${league.ranked.length}` : 'Not ranked yet' })()}</span>
            </span>
            <span className="display numeric text-5xl">{league.ratingOf(playerId)}</span>
          </Link>
        )}
        <dl className="mt-2 grid grid-cols-3 gap-2">
          <Stat label="Games" value={String(games)} />
          <Stat label="Win rate" value={record.winRate === null ? '—' : `${Math.round(record.winRate * 100)}%`} />
          <Stat label="Streak" value={record.streak ? `${record.streak.result}${record.streak.count}` : '—'} />
        </dl>
        </>
      )}

      <Link to="/matches/new" className="btn btn-light mt-6 min-h-14 w-full text-base">
        <Plus className="size-5" aria-hidden /> New match
      </Link>

      {data && data.mine.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Last match</h2>
          <MatchCard match={data.mine[0]!} roster={rosterOf(data.mine[0]!.id)} players={players} meId={playerId} />
        </section>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface px-4 py-3">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="display numeric mt-1 text-4xl">{value}</dd>
    </div>
  )
}
