/** Tournaments (M8) around the app: the group's list + champions, the Home card, the trophy badge. */
import { ChevronRight, Plus, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMyTournaments, useTournaments } from '../app/tournaments'
import type { Tournament } from '../app/tournamentStore'
import { formatStart, settingsLine } from '../app/tournamentText'

const STATUS: Record<Tournament['status'], string> = { upcoming: 'Sign-up open', live: 'Live now', done: 'Finished', cancelled: 'Cancelled' }

function Row({ t }: { t: Tournament }) {
  return (
    <Link to={`/tournaments/${t.id}`} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 hover:bg-raised">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-extrabold">{t.state.name}</span>
        <span className="block truncate text-xs text-muted">{formatStart(t.state.startsAt)} · {settingsLine(t.state)}</span>
      </span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${t.status === 'live' ? 'bg-ball text-ink' : 'bg-raised text-muted'}`}>{STATUS[t.status]}</span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
    </Link>
  )
}

/** The group page's Tournaments tab. */
export function GroupTournaments({ groupId, nameOf }: { groupId: string; nameOf: (id: string) => string }) {
  const list = useTournaments([groupId])
  if (!list) return null
  const champs = list.filter((t) => t.status === 'done' && t.championPlayers.length)
  return (
    <section className="mt-4" aria-label="Tournaments">
      <Link to={`/groups/${groupId}/tournaments/new`} className="btn btn-primary w-full">
        <Plus className="size-5" aria-hidden /> New tournament
      </Link>
      {list.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No tournaments yet. Anyone in the group can start one.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">{list.map((t) => <li key={t.id}><Row t={t} /></li>)}</ul>
      )}
      {champs.length > 0 && (
        <section aria-label="Champions" className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Champions</h2>
          <ol className="flex flex-col gap-2">
            {champs.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
                <Trophy className="size-5 shrink-0 text-accent" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-bold">{t.championPlayers.map(nameOf).join(' & ')}</span>
                <span className="truncate text-xs text-muted">{t.state.name}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </section>
  )
}

/** Home: tournaments that are live or still to come, soonest first. */
export function TournamentCards() {
  const list = useMyTournaments()
  const soon = (list ?? [])
    .filter((t) => t.status === 'live' || t.status === 'upcoming')
    .sort((a, b) => (a.status === b.status ? a.state.startsAt.localeCompare(b.state.startsAt) : a.status === 'live' ? -1 : 1))
  if (!soon.length) return null
  return (
    <section className="mt-6" aria-label="Tournaments">
      <h2 className="mb-2 font-extrabold">Tournaments</h2>
      <ul className="flex flex-col gap-2">{soon.slice(0, 3).map((t) => <li key={t.id}><Row t={t} /></li>)}</ul>
    </section>
  )
}

/** How many tournaments this player has won (of the ones you can see). */
export function useTitles(playerId: string): number {
  const list = useMyTournaments()
  return (list ?? []).filter((t) => t.status === 'done' && t.championPlayers.includes(playerId)).length
}

export function ChampionBadge({ playerId }: { playerId: string }) {
  const n = useTitles(playerId)
  if (!n) return null
  return (
    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-ball px-3 py-1 text-sm font-extrabold text-ink" aria-label={`${n} tournament ${n === 1 ? 'win' : 'wins'}`}>
      <Trophy className="size-4" aria-hidden /> ×{n}
    </span>
  )
}
