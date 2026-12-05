import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { FindGroupCard, GroupChoiceSheet, useMyGroups } from '../app/groups'
import { usePlayersById } from '../app/hooks'
import { buildGroupLeague } from '../app/league'
import { useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { Form } from '../components/Form'
import { HistoryRow } from '../components/HistoryRow'
import { LiveSessionCard } from '../components/LiveSessionCard'
import { MatchCard } from '../components/MatchCard'
import { TournamentCards } from '../components/TournamentBits'
import { useTournamentMatchIds } from '../app/tournaments'
import { listMatches } from '../db/repo'
import { db } from '../db/schema'
import { bestPartners, topRival, type ProfileMatch } from '../domain/profile'
import { playerRecord, type Result } from '../domain/stats'
import type { TeamId } from '../domain/types'
import type { HistoryItem } from '../sync/overall'

const RECENT = 5

function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function HomePage() {
  const { player, playerId } = useSession()
  const players = usePlayersById()
  const groups = useMyGroups()
  const tournamentIds = useTournamentMatchIds()
  const board = useOverall()

  const data = useLiveQuery(async () => {
    const me = playerId ?? ''
    const [all, roster, allPlayers, groupRows] = await Promise.all([
      listMatches(db), db.match_players.toArray(), db.players.toArray(), db.groups.toArray(),
    ])
    const mineIds = new Set(roster.filter((r) => r.player_id === me).map((r) => r.match_id))
    const names = new Map(allPlayers.map((p) => [p.id, p]))
    const groupName = new Map(groupRows.map((g) => [g.id, g.name]))
    // Every match I played, from every group (left ones too), newest first.
    const recent: HistoryItem[] = all
      .filter((m) => mineIds.has(m.id) && m.status === 'completed' && m.winner)
      .sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))
      .slice(0, RECENT)
      .map((m) => ({
        match: m,
        roster: roster.filter((r) => r.match_id === m.id).map((r) => ({
          ...r, display_name: names.get(r.player_id)?.display_name ?? '?', avatar: names.get(r.player_id)?.avatar ?? '?',
        })),
        groupName: groupName.get(m.group_id) ?? '',
        delta: null,
      }))
    // My finished games from every group, for my record, partners and rival.
    const played: ProfileMatch[] = all
      .filter((m) => mineIds.has(m.id) && m.status === 'completed' && m.winner && m.finished_at)
      .map((m) => {
        const side = (t: TeamId) => roster.filter((r) => r.match_id === m.id && r.team === t).sort((a, b) => a.position - b.position).map((r) => r.player_id)
        return { id: m.id, finished_at: m.finished_at!, winner: m.winner!, teams: { A: side('A'), B: side('B') } }
      })
    const record = playerRecord(played.map((m) => ({ id: m.id, finished_at: m.finished_at, winner: m.winner, myTeam: m.teams.A.includes(me) ? 'A' : 'B' })))
    const partner = bestPartners(me, played)[0] ?? null
    const rival = topRival(me, played)
    return { live: all.filter((m) => m.status === 'active' || m.status === 'paused'), roster, recent, record, partner, rival }
  }, [playerId])

  const cards = useLiveQuery(async () => {
    if (!groups?.length) return []
    const [allPlayers, roster] = await Promise.all([db.players.toArray(), db.match_players.toArray()])
    return Promise.all(groups.map(async (g) => {
      const [matches, members] = await Promise.all([
        db.matches.where('group_id').equals(g.id).toArray(),
        db.group_members.where('group_id').equals(g.id).toArray(),
      ])
      const { league } = buildGroupLeague(allPlayers, matches, roster, members)
      const rank = league.ranked.findIndex((r) => r.player.id === playerId)
      const last = league.completed.at(-1)
      return { group: g, members: members.length, rank: rank >= 0 ? rank + 1 : null, last: last?.match ?? null }
    }))
  }, [groups, playerId])

  const entryIndex = board?.data?.findIndex((e) => e.player.id === playerId) ?? -1
  const entry = entryIndex >= 0 ? board!.data![entryIndex] : undefined
  const nameOf = (id: string) => players.get(id)?.display_name ?? '?'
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

      <GroupChoiceSheet />
      <FindGroupCard />

      {playerId && groups?.map((g) => <LiveSessionCard key={g.id} group={g} me={playerId} players={players} />)}
      <TournamentCards />

      {data && data.live.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-paddle">Live now</h2>
          <ul className="flex flex-col gap-2">
            {data.live.map((m) => <li key={m.id}><MatchCard match={m} roster={rosterOf(m.id)} players={players} meId={playerId} /></li>)}
          </ul>
        </section>
      )}

      {board && (
        <Link to="/rankings" className="mt-6 flex items-center justify-between gap-4 rounded-[var(--radius-panel)] bg-surface px-5 py-4 hover:bg-raised">
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-muted">Overall PickleRank</span>
            <span className="block text-sm font-bold">
              {!board.data ? 'Connect to see your overall rank' : entry ? `#${entryIndex + 1} of ${board.data.length}` : 'Not ranked yet'}
            </span>
            {entry && entry.form.length > 0 && <span className="mt-1 block"><Form form={[...entry.form].reverse() as Result[]} label="Last 5" /></span>}
          </span>
          <span className="display numeric text-5xl">{entry?.rating ?? (board.data ? 1000 : '—')}</span>
        </Link>
      )}

      {data && data.record.games > 0 && (
        <section aria-labelledby="your-game" className="mt-4 rounded-[var(--radius-panel)] bg-surface px-5 py-4">
          <h2 id="your-game" className="text-xs font-semibold text-muted">Your game</h2>
          <dl className="mt-2 grid grid-cols-3 gap-2">
            <Stat label="Games" value={String(data.record.games)} />
            <Stat label="Win rate" value={`${Math.round((data.record.winRate ?? 0) * 100)}%`} />
            <Stat label="Streak" value={data.record.streak ? `${data.record.streak.result}${data.record.streak.count}` : '—'} />
          </dl>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Person label="Best partner" id={data.partner?.partnerId} wl={data.partner} empty="3 games with one partner" nameOf={nameOf} />
            <Person label="Top rival" id={data.rival?.opponentId} wl={data.rival} empty="Play someone twice" nameOf={nameOf} />
          </div>
        </section>
      )}

      <Link to="/matches/new" className="btn btn-light mt-4 min-h-14 w-full text-base">
        <Plus className="size-5" aria-hidden /> New match
      </Link>

      {cards && cards.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Your groups</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {cards.map(({ group, members, rank, last }) => (
              <li key={group.id}>
                <Link to={`/groups/${group.id}`} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 hover:bg-raised">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{group.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {members} {members === 1 ? 'member' : 'members'}
                      {last && ` · Last: ${last.score_a}–${last.score_b}`}
                    </span>
                  </span>
                  <span className="display numeric text-3xl">{rank ? `#${rank}` : '—'}</span>
                  <ChevronRight className="size-5 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && (
        data.recent.length === 0 ? (
          <div className="mt-8 rounded-[var(--radius-panel)] bg-ball p-6 text-court">
            <p className="display text-4xl">Your first game is waiting.</p>
            <p className="mt-2 font-medium">Play a match and your record, streaks and rank start here.</p>
          </div>
        ) : (
          <section className="mt-8">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-sm font-bold text-muted">Recent matches</h2>
              <Link to={`/players/${playerId}`} className="text-sm font-semibold text-muted hover:text-chalk">All</Link>
            </div>
            <ul className="flex flex-col gap-2">
              {data.recent.map((it) => (
                <li key={it.match.id}><HistoryRow item={it} pid={playerId ?? ''} nameOf={nameOf} linked tournament={tournamentIds.has(it.match.id)} /></li>
              ))}
            </ul>
          </section>
        )
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[0.6875rem] font-semibold text-muted">{label}</dt>
      <dd className="display numeric text-4xl">{value}</dd>
    </div>
  )
}

function Person({ label, id, wl, empty, nameOf }: {
  label: string
  id: string | undefined
  wl: { wins: number; losses: number } | null
  empty: string
  nameOf: (id: string) => string
}) {
  const body = (
    <>
      <span className="block text-[0.6875rem] font-semibold text-muted">{label}</span>
      <span className="block truncate font-bold uppercase">{id ? nameOf(id) : <span className="normal-case font-normal text-muted">{empty}</span>}</span>
      {id && wl && <span className="numeric text-xs text-muted">{wl.wins}–{wl.losses}</span>}
    </>
  )
  return id ? (
    <Link to={`/players/${id}`} className="rounded-xl bg-raised px-3 py-2 hover:bg-court">{body}</Link>
  ) : (
    <div className="rounded-xl bg-raised px-3 py-2">{body}</div>
  )
}
