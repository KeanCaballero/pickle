import { useLiveQuery } from 'dexie-react-hooks'
import { History, SearchX, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { usePlayersById } from '../app/hooks'
import { useMyGames } from '../app/myGames'
import { useSession } from '../app/session'
import { useTournamentMatchIds } from '../app/tournaments'
import { HistoryRow } from '../components/HistoryRow'
import { LiveGameCard } from '../components/LiveGameCard'
import { listMatches } from '../db/repo'
import { db } from '../db/schema'
import { filterHistory, isFiltered, NO_FILTERS, type HistoryFilters, type Range } from '../domain/historyFilter'
import { Button, EmptyState, Field, PageHeader, Segmented } from '../ui'

/** "Your games": every game you played, your side first, with search, filters and dates. */
export function MatchesPage() {
  const { playerId } = useSession()
  const players = usePlayersById()
  const games = useMyGames()
  const tournamentIds = useTournamentMatchIds()
  const [f, setF] = useState<HistoryFilters>(NO_FILTERS)
  const set = (p: Partial<HistoryFilters>) => setF((x) => ({ ...x, ...p }))

  const live = useLiveQuery(async () => {
    const me = playerId ?? ''
    const [all, roster] = await Promise.all([listMatches(db), db.match_players.toArray()])
    const mine = new Set(roster.filter((r) => r.player_id === me).map((r) => r.match_id))
    return { matches: all.filter((m) => (m.status === 'active' || m.status === 'paused') && mine.has(m.id)), roster }
  }, [playerId])

  const groups = useMemo(() => {
    const m = new Map<string, string>()
    for (const it of games ?? []) m.set(it.match.group_id, it.groupName || 'Former group')
    return [...m].sort((a, b) => a[1].localeCompare(b[1]))
  }, [games])
  const shown = games ? filterHistory(games, playerId ?? '', f, new Date()) : []
  const nameOf = (id: string) => players.get(id)?.display_name ?? games?.flatMap((g) => g.roster).find((r) => r.player_id === id)?.display_name ?? '?'

  return (
    <div className="pb-6">
      <PageHeader title="Your games" back={{ to: '/me', label: 'Me' }} />

      {live && live.matches.length > 0 && (
        <div className="mb-5 flex flex-col gap-3">
          {live.matches.map((m) => <LiveGameCard key={m.id} match={m} roster={live.roster.filter((r) => r.match_id === m.id)} players={players} me={playerId} />)}
        </div>
      )}

      {games && games.length === 0 ? (
        <EmptyState icon={History} title="No games yet" action={<Button size="md" to="/play">Start a game</Button>} />
      ) : games && (
        <>
          <div className="flex flex-col gap-3">
            <div className="relative">
              <Field id="history-search" label="Search by player" type="search" autoComplete="off" value={f.query} onChange={(e) => set({ query: e.target.value })} />
              <button
                type="button"
                aria-label="Clear search"
                tabIndex={f.query.length > 0 ? 0 : -1}
                onClick={() => set({ query: '' })}
                className={`pressable absolute right-1.5 bottom-1.5 grid size-10 place-items-center rounded-full text-muted transition-[opacity,transform,background-color] duration-150 ease-snap hover:bg-raised hover:text-text ${
                  f.query.length > 0 ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0'
                }`}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <Segmented<HistoryFilters['result']> label="Result" value={f.result} onChange={(result) => set({ result })} options={[['all', 'All'], ['won', 'Won'], ['lost', 'Lost']]} />
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[0.8125rem] font-semibold text-muted">
                Group
                <select className="field" value={f.groupId} onChange={(e) => set({ groupId: e.target.value })}>
                  <option value="">All groups</option>
                  {groups.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[0.8125rem] font-semibold text-muted">
                Format
                <select className="field" value={f.format} onChange={(e) => set({ format: e.target.value as HistoryFilters['format'] })}>
                  <option value="all">All formats</option>
                  <option value="singles">Singles</option>
                  <option value="doubles">Doubles</option>
                </select>
              </label>
            </div>
            <Segmented<Range> label="Dates" value={f.range} onChange={(range) => set({ range })} options={[['all', 'All'], ['week', 'Week'], ['month', 'Month'], ['custom', 'Custom']]} />
            {f.range === 'custom' && (
              <div className="pk-stage-item grid grid-cols-2 gap-2">
                <Field id="history-from" label="From" type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
                <Field id="history-to" label="To" type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
              </div>
            )}
          </div>

          <div className="mt-5 mb-2 flex min-h-11 items-center justify-between">
            <p key={shown.length} className="pk-text-swap text-[0.8125rem] font-semibold text-muted" aria-live="polite">{shown.length} {shown.length === 1 ? 'game' : 'games'}</p>
            {isFiltered(f) && <Button variant="ghost" size="md" onClick={() => setF(NO_FILTERS)}>Clear filters</Button>}
          </div>

          {shown.length === 0 ? (
            <EmptyState icon={SearchX} title="No games match" />
          ) : (
            <ul aria-label="Your games" className="flex flex-col gap-2">
              {shown.map((it) => (
                <li key={it.match.id}><HistoryRow item={it} pid={playerId ?? ''} nameOf={nameOf} linked tournament={tournamentIds.has(it.match.id)} /></li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
