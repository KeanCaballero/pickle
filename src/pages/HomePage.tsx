import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, CircleHelp, Plus, Trophy } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useUnread } from '../app/activity'
import { FindGroupCard, GroupChoiceSheet, useMyGroups } from '../app/groups'
import { usePlayersById } from '../app/hooks'
import { buildGroupLeague } from '../app/league'
import { useMyGames } from '../app/myGames'
import { useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { triggerAppTourReplay, WELCOME_REPLAY_EVENT } from '../app/tourEvents'
import { useTournamentMatchIds } from '../app/tournaments'
import { HistoryRow } from '../components/HistoryRow'
import { NextGameCard } from '../components/GameBits'
import { LiveGameCard } from '../components/LiveGameCard'
import { LiveSessionCard } from '../components/LiveSessionCard'
import { BrandIcon } from '../components/Logo'
import { OnboardingWalkthrough, QuickStartCard } from '../components/OnboardingFlow'
import { TournamentCards } from '../components/TournamentBits'
import { WeeklyRecapCard } from '../components/WeeklyRecapCard'
import { listMatches } from '../db/repo'
import { db } from '../db/schema'
import { formatDelta } from '../domain/gameLine'
import { hasSeenOnboarding } from '../domain/onboarding'
import { playerRecord } from '../domain/stats'
import { Button, EmptyState, List, ListRow, PageHeader, Stat } from '../ui'

const RECENT = 5
const at = (i: number) => ({ '--i': i }) as CSSProperties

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
  const games = useMyGames()
  const [showAllLive, setShowAllLive] = useState(false)
  const [tourOpen, setTourOpen] = useState(() => !!playerId && !hasSeenOnboarding(playerId))
  const [manualWelcomeOpen, setManualWelcomeOpen] = useState(false)

  useEffect(() => {
    const onWelcome = () => setManualWelcomeOpen(true)
    window.addEventListener(WELCOME_REPLAY_EVENT, onWelcome)
    return () => window.removeEventListener(WELCOME_REPLAY_EVENT, onWelcome)
  }, [])

  const live = useLiveQuery(async () => {
    const me = playerId ?? ''
    const [all, roster] = await Promise.all([listMatches(db), db.match_players.toArray()])
    const mine = new Set(roster.filter((r) => r.player_id === me).map((r) => r.match_id))
    const matches = all.filter((m) => (m.status === 'active' || m.status === 'paused') && (mine.has(m.id) || m.scorer_id === me))
    return { matches, roster }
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
  const record = games ? playerRecord(games.map((g) => ({
    id: g.match.id, finished_at: g.match.finished_at ?? '', winner: g.match.winner!,
    myTeam: g.roster.find((r) => r.player_id === playerId)?.team ?? 'A',
  }))) : null
  const lastChange = games?.find((g) => g.delta !== null)?.delta ?? null
  const recent = games?.slice(0, RECENT)

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${player?.display_name ?? ''}`}
        status={
          <span className="flex items-center gap-1.5 sm:gap-2">
            <BrandIcon className="size-7 shrink-0" />
            <span className="text-[0.8125rem] font-semibold text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
            {playerId && <TourHelpButton />}
            {playerId && <ActivityBell />}
          </span>
        }
        action={
          <span data-tour="new-match" className="inline-flex shrink-0">
            <Button size="md" icon={Plus} to="/play" className="shrink-0 px-4">New match</Button>
          </span>
        }
      />

      <GroupChoiceSheet />
      {playerId && (
        <OnboardingWalkthrough
          open={manualWelcomeOpen || (tourOpen && !!groups && groups.length > 0 && !!games && games.length === 0)}
          playerId={playerId}
          onClose={() => {
            setTourOpen(false)
            setManualWelcomeOpen(false)
          }}
          onStartInteractiveTour={triggerAppTourReplay}
        />
      )}

      <div className="lg:mt-2 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div data-tour="home-overview" className="min-w-0 lg:col-span-7">
          {playerId && groups && games && (
            <QuickStartCard
              playerId={playerId}
              hasGroup={groups.length > 0}
              firstGroupId={groups[0]?.id ?? null}
              maxGroupMembers={Math.max(0, ...(cards ?? []).map((c) => c.members))}
              matchCount={games.length}
              onReplayTour={triggerAppTourReplay}
            />
          )}
          {games && games.length > 0 && record && (
            <Link to="/rankings" viewTransition style={at(0)} className="pk-stage-item pressable mt-4 grid grid-cols-3 gap-2 lg:mt-0">
              {/* Named by its content, so screen readers hear the numbers too. */}
              <span className="sr-only">Overall PickleRank:</span>
              <Stat label="PickleRank" value={entry?.rating ?? '—'} sub={lastChange !== null ? formatDelta(lastChange) : '—'} />
              <Stat label="Rank" value={entry ? `#${entryIndex + 1}` : '—'} sub={board?.data ? `of ${board.data.length}` : 'Connect to see'} />
              <Stat label="Win rate" value={`${Math.round((record.winRate ?? 0) * 100)}%`} sub={`${record.games} ${record.games === 1 ? 'game' : 'games'}`} />
            </Link>
          )}

          {playerId && groups?.map((g) => <LiveSessionCard key={g.id} group={g} me={playerId} players={players} />)}
          <TournamentCards />

          {live && live.matches.length > 0 && (
            <section aria-labelledby="live-title" style={at(1)} className="pk-stage-item mt-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 id="live-title" className="text-[0.9375rem] font-semibold">Live now</h2>
                {live.matches.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setShowAllLive((v) => !v)}
                    className="pressable inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-accent transition-colors hover:bg-raised"
                  >
                    <span key={showAllLive ? 'less' : 'all'} className="pk-text-swap">
                      {showAllLive ? 'Show fewer' : `Show all ${live.matches.length} live`}
                    </span>
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {(showAllLive ? live.matches : live.matches.slice(0, 2)).map((m) => (
                  <LiveGameCard key={m.id} match={m} roster={live.roster.filter((r) => r.match_id === m.id)} players={players} me={playerId} />
                ))}
              </div>
            </section>
          )}

          {games && (!recent?.length ? (
            <EmptyState className="pk-stage-item mt-5" icon={Trophy} title="Your first game is waiting."
              action={<Button size="md" to="/play">Start a game</Button>} />
          ) : (
            <section aria-labelledby="recent-title" style={at(2)} className="pk-stage-item mt-5">
              <div className="mb-2 flex items-center justify-between">
                <h2 id="recent-title" className="text-[0.9375rem] font-semibold">Recent games</h2>
                <Link to="/matches" viewTransition className="inline-flex min-h-11 items-center px-2 text-[0.9375rem] font-semibold text-accent">All games</Link>
              </div>
              <ul className="flex flex-col gap-2">
                {recent.map((it) => (
                  <li key={it.match.id}><HistoryRow item={it} pid={playerId ?? ''} nameOf={nameOf} linked tournament={tournamentIds.has(it.match.id)} /></li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="min-w-0 lg:col-span-5">
          <FindGroupCard />
          {playerId && <NextGameCard />}

          {player && games && games.length > 0 && (
            <WeeklyRecapCard
              player={player}
              rating={entry?.rating ?? 1000}
              rank={entry ? entryIndex + 1 : null}
              players={players}
              matches={games.map((g) => ({
                id: g.match.id,
                finished_at: g.match.finished_at,
                winner: g.match.winner,
                teamA: g.roster.filter((r) => r.team === 'A').map((r) => r.player_id),
                teamB: g.roster.filter((r) => r.team === 'B').map((r) => r.player_id),
                delta: g.delta,
              }))}
            />
          )}

          {cards && cards.length > 0 && (
            <section aria-labelledby="groups-title" style={at(3)} className="pk-stage-item mt-5 lg:mt-0">
              <h2 id="groups-title" className="mb-2 text-[0.9375rem] font-semibold">Your groups</h2>
              <List>
                {cards.map(({ group, members, rank, last }) => (
                  <ListRow key={group.id} to={`/groups/${group.id}`} chevron title={group.name}
                    subtitle={`${members} ${members === 1 ? 'member' : 'members'}${last ? ` · Last: ${last.score_a}–${last.score_b}` : ''}`}
                    trailing={<span className="numeric text-[1.25rem] font-semibold">{rank ? `#${rank}` : '—'}</span>} />
                ))}
              </List>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

function TourHelpButton() {
  return (
    <button
      type="button"
      data-tour="tour-help"
      onClick={triggerAppTourReplay}
      aria-label="App tutorial"
      title="Interactive app tutorial"
      className="pressable grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
    >
      <CircleHelp className="size-5" aria-hidden />
    </button>
  )
}

function ActivityBell() {
  const unread = useUnread()
  return (
    <Link to="/activity" viewTransition data-tour="activity-bell" aria-label={unread ? 'Activity, new' : 'Activity'}
      className="pressable relative grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-text">
      <Bell className="size-5" aria-hidden />
      {unread && <span aria-hidden className="absolute top-2.5 right-2.5 size-2.5 rounded-full border-2 border-page bg-accent" />}
    </Link>
  )
}
