import { useMemo, useState } from 'react'
import { toDetailGame, usePlayerGames } from '../app/analyticsHooks'
import { useMyGroups } from '../app/groups'
import { useGroupLeague } from '../app/league'
import { useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import {
  filterGames, longestWinStreak, monthly, ratingAfter, rollingWinRate, UNLOCK_GAMES, type Game, type MonthRow,
} from '../domain/analytics'
import { averageMargin, byFormat, closeRecord, partnerRecords, rivals, type DetailGame, type PersonRecord, type WL } from '../domain/breakdown'
import { rivalrySummary, type RivalryMatch } from '../domain/rivalry'
import { buildHeadToHeadCard, type ShareCardPayload } from '../domain/shareCard'
import type { MatchFormat, TeamId } from '../domain/types'
import { Segmented } from '../ui'
import { LineChart } from './LineChart'
import { RivalryPanel } from './RivalryPanel'
import { ShareCardSheet } from './ShareCardSheet'

type FormatFilter = 'all' | MatchFormat
const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`)
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const monthName = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y!, m! - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
}

/** Profile analytics (M6): rating and win-rate lines, records, months, compare. */
export function PlayerStats({ playerId, name }: { playerId: string; name: string }) {
  const { playerId: me } = useSession()
  const data = usePlayerGames(playerId)
  const myGroups = useMyGroups()
  const board = useOverall()
  const [groupId, setGroupId] = useState('')
  const [format, setFormat] = useState<FormatFilter>('all')
  const [otherId, setOtherId] = useState('')
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  const other = usePlayerGames(otherId || undefined)
  // The rating within a group needs that group's matches, which are on this phone only if I'm in it.
  const inGroup = !!groupId && !!myGroups?.some((g) => g.id === groupId)
  const group = useGroupLeague(inGroup ? groupId : undefined)

  const groupNames = useMemo(() => {
    const m = new Map<string, string>()
    for (const it of data?.items ?? []) m.set(it.match.group_id, it.groupName)
    return [...m].sort((a, b) => a[1].localeCompare(b[1]))
  }, [data])

  const total = data?.games.length ?? 0
  const filters = { groupId: groupId || undefined, format: format === 'all' ? undefined : format }
  const games = data ? filterGames(data.games, filters) : []
  const otherGames = other ? filterGames(other.games, filters) : []
  const boardRating = (pid: string) => board?.data?.find((e) => e.player.id === pid)?.rating
  /**
   * The rating line for the filtered games: the rating after each game is
   * worked out over everything in scope (all games, or all of this group's
   * games when it's my group), anchored on the rating now, then the filtered
   * games' points are picked out.
   */
  const line = (all: Game[], shown: Game[], pid: string) => {
    const after =
      inGroup && group
        ? ratingAfter(
            all.filter((x) => x.groupId === groupId).map((x) => ({ ...x, delta: group.league.changeFor(x.id, pid) ?? 0 })),
            group.league.ratingOf(pid),
          )
        : ratingAfter(all, boardRating(pid))
    const ids = new Set(shown.map((x) => x.id))
    return [...after].filter(([gid]) => ids.has(gid)).map(([, r]) => r) // oldest first
  }
  const otherName = board?.data?.find((e) => e.player.id === otherId)?.player.display_name ?? ''
  const groupName = groupNames.find(([id]) => id === groupId)?.[1]
  const ratingLabel = inGroup && groupName ? `Rating in ${groupName}` : 'PickleRank'

  const vs = useMemo(() => {
    if (!data || !otherId) return null
    const ms: RivalryMatch[] = data.items
      .filter((it) => !!it.match.winner && !!it.match.finished_at)
      .map((it) => ({
        id: it.match.id,
        finished_at: it.match.finished_at ?? '',
        format: it.match.format,
        groupId: it.match.group_id,
        groupName: it.groupName,
        score_a: it.match.score_a,
        score_b: it.match.score_b,
        winner: it.match.winner as TeamId,
        teams: { A: it.roster.filter((r) => r.team === 'A').map((r) => r.player_id), B: it.roster.filter((r) => r.team === 'B').map((r) => r.player_id) },
      }))
    return rivalrySummary(playerId, otherId, ms, filters)
  }, [data, otherId, playerId, filters.groupId, filters.format])

  return (
    <section aria-label="Stats" className="mt-8">
      <h2 className="mb-2 text-sm font-bold text-muted">Stats</h2>
      {!data || !board ? (
        <p className="text-sm text-muted">Loading stats…</p>
      ) : total < UNLOCK_GAMES ? (
        <p className="rounded-2xl bg-surface px-4 py-3 text-sm font-semibold">
          {playerId === me
            ? `Play ${UNLOCK_GAMES - total} more ${UNLOCK_GAMES - total === 1 ? 'game' : 'games'} to unlock your stats.`
            : `${name}'s stats unlock after ${UNLOCK_GAMES} games (${UNLOCK_GAMES - total} to go).`}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-muted">
              Group
              <select className="field" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">All groups</option>
                {groupNames.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
              </select>
            </label>
            <Segmented<FormatFilter> label="Format" className="w-full sm:w-auto" value={format} onChange={setFormat}
              options={[['all', 'All'], ['singles', 'Singles'], ['doubles', 'Doubles']]} />
          </div>
          {groupId && !inGroup && (
            <p className="text-xs text-muted">You're not in this group, so the chart shows the overall PickleRank.</p>
          )}
          {!data.complete && <p className="text-xs text-muted">Showing the games loaded so far. Connect to see all of them.</p>}
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            Compare with
            <select className="field" value={otherId} onChange={(e) => setOtherId(e.target.value)}>
              <option value="">Nobody</option>
              {(board?.data ?? [])
                .filter((e) => e.player.id !== playerId)
                .sort((a, b) => a.player.display_name.localeCompare(b.player.display_name))
                .map((e) => <option key={e.player.id} value={e.player.id}>{e.player.display_name}</option>)}
            </select>
          </label>
          {vs && otherName && (
            <RivalryPanel
              meName={name}
              themName={otherName}
              themAvatar={board?.data?.find((e) => e.player.id === otherId)?.player.avatar}
              summary={vs}
              incomplete={!data.complete}
              labels={{ against: 'Against each other', together: 'As partners' }}
              onShare={() =>
                setShareCard(
                  buildHeadToHeadCard({
                    playerA: name,
                    playerB: otherName,
                    winsA: vs.against.wins,
                    winsB: vs.against.losses,
                    label: vs.label,
                    groupName: groupName,
                  }),
                )
              }
            />
          )}

          {games.length === 0 ? (
            <p className="rounded-2xl bg-surface px-4 py-3 text-sm">{format === 'all' ? 'No games in this group yet.' : `No ${format} games yet.`}</p>
          ) : (
            <>
              <LineChart
                title={ratingLabel}
                label={`${ratingLabel === 'PickleRank' ? 'Rating' : ratingLabel} after each game${otherId && otherGames.length ? `: ${name} and ${otherName}` : ''}`}
                series={[
                  { name, values: line(data.games, games, playerId), className: 'stroke-accent' },
                  ...(otherId && otherGames.length ? [{ name: otherName, values: line(other!.games, otherGames, otherId), className: 'stroke-live' }] : []),
                ]}
              />
              <LineChart
                title="Win rate, last 10 games"
                label="Win rate over the last 10 games"
                series={[{ name: 'Win rate (last 10)', values: rollingWinRate(games), className: 'stroke-win' }]}
                min={0}
                max={1}
                format={(n) => pct(n)}
              />
              <Records games={games} />
              <Breakdown
                games={data.items
                  .filter((it) => (!filters.groupId || it.match.group_id === filters.groupId) && (!filters.format || it.match.format === filters.format))
                  .flatMap((it) => toDetailGame(it, playerId) ?? [])}
                nameOf={(pid) => data.items.flatMap((it) => it.roster).find((r) => r.player_id === pid)?.display_name ?? '?'}
              />
              <Months rows={monthly(games)} />
            </>
          )}

        </div>
      )}
      <ShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
    </section>
  )
}

function Records({ games }: { games: Game[] }) {
  const best = monthly(games, new Date(), 120).find((r) => r.best)
  return (
    <dl className="grid grid-cols-2 gap-2">
      <div className="rounded-2xl bg-surface px-4 py-3">
        <dt className="text-xs font-semibold text-muted">Longest win streak</dt>
        <dd className="display numeric text-4xl">{longestWinStreak(games)}</dd>
      </div>
      <div className="rounded-2xl bg-surface px-4 py-3">
        <dt className="text-xs font-semibold text-muted">Best month ever</dt>
        <dd className="font-extrabold">{best ? `${monthName(best.month)} · ${pct(best.winRate)}` : <span className="font-normal text-muted">5 games in a month</span>}</dd>
      </div>
    </dl>
  )
}

function Months({ rows: all }: { rows: MonthRow[] }) {
  const rows = all.filter((r) => r.games > 0)
  if (rows.length === 0) return <p className="rounded-2xl bg-surface px-4 py-3 text-[0.9375rem] text-muted">No games in the last 6 months.</p>
  return (
    <table aria-label="Monthly" className="w-full overflow-hidden rounded-2xl bg-surface text-sm">
      <thead className="text-left text-xs text-muted">
        <tr>
          <th className="px-3 py-2 font-semibold">Month</th>
          <th className="px-2 py-2 text-right font-semibold">Games</th>
          <th className="px-2 py-2 text-right font-semibold">W–L</th>
          <th className="px-2 py-2 text-right font-semibold">Win</th>
          <th className="px-3 py-2 text-right font-semibold">Rating</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.month} className={`border-t border-line ${r.best ? 'bg-ball/15 font-bold' : ''}`}>
            <td className="px-3 py-2">{monthName(r.month)}{r.best && <span className="sr-only"> (best month)</span>}</td>
            <td className="numeric px-2 py-2 text-right">{r.games}</td>
            <td className="numeric px-2 py-2 text-right">{r.games ? `${r.wins}–${r.losses}` : '—'}</td>
            <td className="numeric px-2 py-2 text-right">{pct(r.winRate)}</td>
            <td className="numeric px-3 py-2 text-right">{r.games ? signed(r.ratingChange) : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const wl = (r: WL) => (r.games ? `${r.wins}–${r.losses}, ${pct(r.winRate)}` : 'No games')

/** M14: how the games went, not just how many were won. */
function Breakdown({ games, nameOf }: { games: DetailGame[]; nameOf: (playerId: string) => string }) {
  const close = closeRecord(games)
  const margin = averageMargin(games)
  const formats = byFormat(games)
  const partners = partnerRecords(games).slice(0, 3)
  const { toughest, favorite } = rivals(games)
  const person = (r: PersonRecord | null) => (r ? `${nameOf(r.id)}, ${r.wins}–${r.losses}` : <span className="font-normal text-muted">No one yet</span>)
  const cell = 'rounded-2xl bg-surface px-4 py-3'
  return (
    <section aria-label="Breakdown" className="flex flex-col gap-2">
      <h3 className="mt-2 text-sm font-bold text-muted">Breakdown</h3>
      <dl className="grid grid-cols-2 gap-2">
        <div className={cell}>
          <dt className="text-xs font-semibold text-muted">Close games</dt>
          <dd className="display numeric text-3xl">{close.wins}–{close.losses}</dd>
          <dd className="text-xs text-muted">Decided by 2 points</dd>
        </div>
        <div className={cell}>
          <dt className="text-xs font-semibold text-muted">Average margin</dt>
          <dd className="display numeric text-3xl">{margin === null ? '—' : margin > 0 ? `+${margin}` : String(margin)}</dd>
          <dd className="text-xs text-muted">Points per game</dd>
        </div>
        <div className={cell}>
          <dt className="text-xs font-semibold text-muted">Singles</dt>
          <dd className="numeric font-extrabold">{wl(formats.singles)}</dd>
        </div>
        <div className={cell}>
          <dt className="text-xs font-semibold text-muted">Doubles</dt>
          <dd className="numeric font-extrabold">{wl(formats.doubles)}</dd>
        </div>
        <div className={cell}>
          <dt className="text-xs font-semibold text-muted">Toughest opponent</dt>
          <dd className="numeric font-extrabold">{person(toughest)}</dd>
        </div>
        <div className={cell}>
          <dt className="text-xs font-semibold text-muted">Favourite opponent</dt>
          <dd className="numeric font-extrabold">{person(favorite)}</dd>
        </div>
      </dl>
      {partners.length > 0 && (
        <>
          <h4 className="mt-1 text-xs font-semibold text-muted">Best partners</h4>
          <ul aria-label="Best partners" className="overflow-hidden rounded-2xl bg-surface text-sm">
            {partners.map((p) => (
              <li key={p.id} className="flex min-h-11 items-center gap-3 border-t border-line px-4 py-2 first:border-t-0">
                <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(p.id)}</span>
                <span className="numeric">{p.wins}–{p.losses}</span>
                <span className="numeric w-12 text-right text-muted">{pct(p.winRate)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
