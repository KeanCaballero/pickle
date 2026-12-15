/** Tournaments (M8) around the app: the group's list + champions, the Home card, the trophy badge. */
import { Plus, Trophy } from 'lucide-react'
import { useMyTournaments, useTournaments } from '../app/tournaments'
import type { Tournament } from '../app/tournamentStore'
import { formatStart, settingsLine } from '../app/tournamentText'
import { Button, Chip, EmptyState, List, ListRow } from '../ui'

const STATUS: Record<Tournament['status'], string> = { upcoming: 'Sign-up open', live: 'Live now', done: 'Finished', cancelled: 'Cancelled' }

function Row({ t }: { t: Tournament }) {
  return (
    <ListRow to={`/tournaments/${t.id}`} title={t.state.name} subtitle={`${formatStart(t.state.startsAt)} · ${settingsLine(t.state)}`} chevron
      trailing={<Chip tone={t.status === 'live' ? 'live' : 'neutral'} label={STATUS[t.status]}>{STATUS[t.status]}</Chip>} />
  )
}

/** The group page's Tournaments tab. */
export function GroupTournaments({ groupId, nameOf }: { groupId: string; nameOf: (id: string) => string }) {
  const list = useTournaments([groupId])
  if (!list) return null
  const champs = list.filter((t) => t.status === 'done' && t.championPlayers.length)
  return (
    <section className="mt-4" aria-label="Tournaments">
      <Button className="w-full" icon={Plus} to={`/groups/${groupId}/tournaments/new`}>New tournament</Button>
      {list.length === 0 ? (
        <EmptyState className="mt-4" icon={Trophy} title="No tournaments yet. Anyone in the group can start one." />
      ) : (
        <List label="Tournaments" className="mt-4">{list.map((t) => <Row key={t.id} t={t} />)}</List>
      )}
      {champs.length > 0 && (
        <section aria-label="Champions" className="mt-8">
          <h2 className="mb-2 text-sm font-semibold text-muted">Champions</h2>
          <List>
            {champs.map((t) => (
              <ListRow key={t.id} leading={<Trophy className="size-5 text-accent" aria-hidden />}
                title={t.championPlayers.map(nameOf).join(' & ')} subtitle={t.state.name} />
            ))}
          </List>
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
      <h2 className="mb-2 font-semibold">Tournaments</h2>
      <List>{soon.slice(0, 3).map((t) => <Row key={t.id} t={t} />)}</List>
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
