import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMyGroups } from '../app/groups'
import { usePlayerGroups, usePlayerHistory, useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { useTournamentMatchIds } from '../app/tournaments'
import { db } from '../db/schema'
import { bestPartners, headToHead, rivals, type ProfileMatch } from '../domain/profile'
import type { Result } from '../domain/stats'
import type { TeamId } from '../domain/types'
import { HISTORY_PAGE, overall, type HistoryItem } from '../sync/overall'
import { Avatar, Card, FormStrip, List, ListRow } from '../ui'
import { Achievements } from './Achievements'
import { HistoryRow } from './HistoryRow'
import { PlayerStats } from './PlayerStats'
import { ChampionBadge } from './TournamentBits'

type Who = { display_name: string; avatar: string }

const toProfileMatch = (item: HistoryItem): ProfileMatch => ({
  id: item.match.id,
  finished_at: item.match.finished_at ?? '',
  winner: item.match.winner as TeamId,
  teams: {
    A: item.roster.filter((r) => r.team === 'A').map((r) => r.player_id),
    B: item.roster.filter((r) => r.team === 'B').map((r) => r.player_id),
  },
})

const RECENT = 5

/**
 * The profile body shared by Me and other players' pages: rank card, record,
 * "You vs", groups, stats and charts, games, partners and rivals.
 * `self` is the Me page: a short recent list and your top partner and rival.
 */
export function PlayerOverview({ playerId: id, self }: { playerId: string; self: boolean }) {
  const { playerId: me } = useSession()
  const local = useLiveQuery(() => db.players.get(id), [id], null)
  const board = useOverall()
  const tournamentIds = useTournamentMatchIds()
  const history = usePlayerHistory(id)
  const groups = usePlayerGroups(id)
  const myGroups = useMyGroups()
  const [older, setOlder] = useState<{ id: string; items: HistoryItem[]; done: boolean }>({ id, items: [], done: false })
  const [loading, setLoading] = useState(false)
  const localMatchIds = useLiveQuery(async () => new Set(await db.matches.toCollection().primaryKeys()), [], new Set<string>())

  if (local === null || !board || !history) return null

  const extra = older.id === id ? older : { id, items: [], done: false }
  const items = [...(history.data ?? []), ...extra.items]
  const entryIndex = board.data?.findIndex((e) => e.player.id === id) ?? -1
  const entry = entryIndex >= 0 ? board.data![entryIndex] : undefined

  const names = new Map<string, Who>()
  for (const it of items) for (const r of it.roster) names.set(r.player_id, { display_name: r.display_name, avatar: r.avatar })
  const who: Who | undefined = local ?? entry?.player ?? names.get(id)
  if (!who) {
    return <p className="mt-4 font-semibold">{history.stale ? 'Connect to see this player.' : "We couldn't find this player."}</p>
  }

  const nameOf = (pid: string) => names.get(pid)?.display_name ?? '?'
  const ms = items.filter((it) => it.match.winner).map(toProfileMatch)
  const vs = !self && me && me !== id ? headToHead(me, id, ms) : null
  const met = vs && vs.with.wins + vs.with.losses + vs.against.wins + vs.against.losses > 0
  const partners = bestPartners(id, ms)
  const rivalList = rivals(id, ms).slice(0, 5)
  const lastPage = extra.items.length ? extra : { done: (history.data?.length ?? 0) < HISTORY_PAGE }
  const myGroupIds = new Set(myGroups?.map((g) => g.id))
  const streak = entry?.streak ?? 0
  const shown = self ? items.slice(0, RECENT) : items

  async function loadMore() {
    const before = items.at(-1)?.match.finished_at
    if (!before) return
    setLoading(true)
    const page = await overall.fetchPlayerHistory(id, before).catch(() => null)
    setLoading(false)
    const got = page?.data ?? []
    setOlder({ id, items: [...extra.items, ...got], done: got.length < HISTORY_PAGE })
  }

  return (
    <div>
      <Card className="flex items-center gap-4 p-4">
        <Avatar avatar={who.avatar} size="lg" />
        <div className="min-w-0 flex-1">
          {self && <p className="truncate text-[1.25rem] font-semibold">{who.display_name}</p>}
          <p className="text-[0.8125rem] font-semibold text-muted">{entry ? `#${entryIndex + 1} overall · ` : 'Not ranked yet · '}PickleRank</p>
          <p className="numeric text-[2.5rem] leading-none font-semibold" aria-label={`PickleRank ${entry?.rating ?? 1000}`}>{entry?.rating ?? 1000}</p>
          <ChampionBadge playerId={id} />
        </div>
      </Card>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        <Tile label="W–L" value={entry ? `${entry.wins}–${entry.losses}` : '0–0'} />
        <Tile label="Win rate" value={entry && entry.wins + entry.losses ? `${Math.round((entry.wins / (entry.wins + entry.losses)) * 100)}%` : '—'} />
        <Tile label="Streak" value={streak ? `${streak > 0 ? 'W' : 'L'}${Math.abs(streak)}` : '—'} />
      </dl>
      {entry && entry.form.length > 0 && (
        <p className="mt-3 flex items-center gap-2 text-[0.8125rem] text-muted">Form <FormStrip form={[...entry.form].reverse() as Result[]} /></p>
      )}

      {met && vs && (
        <section aria-label={`You vs ${who.display_name}`} className="mt-5 rounded-[1.375rem] bg-ball p-5 text-ink">
          <h2 className="text-[1.25rem] font-semibold">You vs {who.display_name}</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            <VsStat label="Together" rec={vs.with} />
            <VsStat label="Against" rec={vs.against} />
          </dl>
        </section>
      )}

      <Achievements playerId={id} />

      <section className="mt-6">
        <h2 className="mb-2 text-[0.9375rem] font-semibold">Groups</h2>
        {!groups?.data ? (
          <p className="text-[0.9375rem] text-muted">{groups?.stale ? 'Connect to see the groups.' : '…'}</p>
        ) : groups.data.length === 0 ? (
          <p className="text-[0.9375rem] text-muted">Not in a group yet.</p>
        ) : (
          <List>
            {groups.data.map((g) => (
              <ListRow key={g.groupId} to={myGroupIds.has(g.groupId) ? `/groups/${g.groupId}` : undefined} chevron={myGroupIds.has(g.groupId)}
                title={g.name} trailing={<span className="numeric text-[0.9375rem] font-semibold text-muted">{g.rank ? `#${g.rank}` : 'Not ranked yet'}</span>} />
            ))}
          </List>
        )}
      </section>

      <PlayerStats playerId={id} name={who.display_name} />

      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[0.9375rem] font-semibold">{self ? 'Recent games' : 'Match history'}</h2>
          {self && items.length > 0 && <Link to="/matches" viewTransition className="inline-flex min-h-11 items-center px-2 text-[0.9375rem] font-semibold text-accent">All games</Link>}
        </div>
        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-5 text-[0.9375rem] text-muted">
            {history.stale && !history.data ? 'Connect to see the games.' : 'No finished matches yet.'}
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {shown.map((it) => (
                <li key={it.match.id}>
                  <HistoryRow item={it} pid={id} nameOf={nameOf} linked={localMatchIds.has(it.match.id)} tournament={tournamentIds.has(it.match.id)} />
                </li>
              ))}
            </ul>
            {!self && !lastPage.done && (
              <button className="btn btn-ghost mt-3 w-full" onClick={loadMore} disabled={loading}>
                {loading ? 'Loading…' : 'Load more'}
              </button>
            )}
          </>
        )}
      </section>

      <PeopleList title={self ? 'Best partner' : 'Best partners'} empty="Play 3 games with the same partner to see this."
        rows={partners.slice(0, self ? 1 : undefined).map((p) => ({ id: p.partnerId, wins: p.wins, losses: p.losses }))} names={names} />
      <PeopleList title={self ? 'Rival' : 'Rivals'} empty="No opponents yet."
        rows={rivalList.slice(0, self ? 1 : undefined).map((r) => ({ id: r.opponentId, wins: r.wins, losses: r.losses }))} names={names} />
    </div>
  )
}

function PeopleList({ title, empty, rows, names }: { title: string; empty: string; rows: { id: string; wins: number; losses: number }[]; names: Map<string, Who> }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[0.9375rem] font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-[0.9375rem] text-muted">{empty}</p>
      ) : (
        <List>
          {rows.map((r) => (
            <ListRow key={r.id} to={`/players/${r.id}`} leading={<Avatar avatar={names.get(r.id)?.avatar ?? '?'} size="sm" />}
              title={names.get(r.id)?.display_name ?? '?'} trailing={<span className="numeric text-[0.9375rem] font-semibold text-muted">{r.wins}–{r.losses}</span>} />
          ))}
        </List>
      )}
    </section>
  )
}

function VsStat({ label, rec }: { label: string; rec: { wins: number; losses: number } }) {
  return (
    <div>
      <dt className="text-[0.8125rem] font-semibold opacity-70">{label}</dt>
      <dd className="numeric text-[2.25rem] leading-none font-semibold">{rec.wins}–{rec.losses}</dd>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.375rem] bg-surface p-3 shadow-[var(--pk-shadow)]">
      <dt className="text-[0.8125rem] font-semibold text-muted">{label}</dt>
      <dd className="numeric mt-1 text-[1.5rem] leading-none font-semibold">{value}</dd>
    </div>
  )
}
