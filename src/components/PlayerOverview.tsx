import { useLiveQuery } from 'dexie-react-hooks'
import { Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePlayerGames } from '../app/analyticsHooks'
import { useMyGroups } from '../app/groups'
import { useKudos } from '../app/kudos'
import { usePlayerSeasonTitles } from '../app/league'
import { usePlayerGroups, usePlayerHistory, useOverall } from '../app/overallHooks'
import { useEquippedFx } from '../app/particleFx'
import { useSession } from '../app/session'
import { useTournamentMatchIds } from '../app/tournaments'
import { db } from '../db/schema'
import { achievements, profileAura } from '../domain/achievements'
import type { FxUnlockContext } from '../domain/particleFx'
import { bestPartners, type ProfileMatch } from '../domain/profile'
import { rivalHighlights, rivalOverviewList, rivalrySummary, type RivalryMatch } from '../domain/rivalry'
import { buildHeadToHeadCard, buildPlayerProfileCard, type ShareCardPayload } from '../domain/shareCard'
import type { Result } from '../domain/stats'
import type { TeamId } from '../domain/types'
import { HISTORY_PAGE, overall, type HistoryItem } from '../sync/overall'
import { Avatar, Button, Card, FormStrip, List, ListRow } from '../ui'
import { Achievements, toAchievementMatch } from './Achievements'
import { HistoryRow } from './HistoryRow'
import { ParticleFxSheet } from './ParticleFxSheet'
import { ParticleOverlay, type FxBurst } from './ParticleOverlay'
import { PlayerStats } from './PlayerStats'
import { ProfileKudos } from './ProfileKudos'
import { RivalryPanel } from './RivalryPanel'
import { ShareCardSheet } from './ShareCardSheet'
import { ChampionBadge, useTitles } from './TournamentBits'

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

const toRivalryMatch = (item: HistoryItem): RivalryMatch => ({
  ...toProfileMatch(item),
  format: item.match.format,
  groupId: item.match.group_id,
  groupName: item.groupName,
  score_a: item.match.score_a,
  score_b: item.match.score_b,
})

const RECENT = 5

function longestWinStreak(items: readonly HistoryItem[], playerId: string): number {
  const ordered = [...items]
    .filter((it) => it.match.winner && it.match.finished_at)
    .sort((a, b) => a.match.finished_at!.localeCompare(b.match.finished_at!) || a.match.id.localeCompare(b.match.id))
  let best = 0
  let run = 0
  for (const it of ordered) {
    const team = it.roster.find((r) => r.player_id === playerId)?.team
    if (!team) continue
    run = it.match.winner === team ? run + 1 : 0
    if (run > best) best = run
  }
  return best
}

/**
 * The profile body shared by Me and other players' pages: rank card, record,
 * "You vs", groups, stats and charts, games, partners and rivals.
 * `self` is the Me page: a short recent list and your top partner and rival.
 */
export function PlayerOverview({
  playerId: id,
  self,
  showSettingsJump = false,
}: {
  playerId: string
  self: boolean
  /** Only true on /me where #me-settings exists; hidden on /rankings self-preview. */
  showSettingsJump?: boolean
}) {
  const { playerId: me } = useSession()
  const local = useLiveQuery(() => db.players.get(id), [id], null)
  const board = useOverall()
  const tournamentIds = useTournamentMatchIds()
  const history = usePlayerHistory(id)
  const playerGames = usePlayerGames(id)
  const groups = usePlayerGroups(id)
  const myGroups = useMyGroups()
  const { summaryFor } = useKudos()
  const seasonTitles = usePlayerSeasonTitles(id)
  const tournamentTitles = useTitles(id)
  const [older, setOlder] = useState<{ id: string; items: HistoryItem[]; done: boolean }>({ id, items: [], done: false })
  const [loading, setLoading] = useState(false)
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  const [fxOpen, setFxOpen] = useState(false)
  const [fxBurst, setFxBurst] = useState<FxBurst | null>(null)
  const [fxPointer, setFxPointer] = useState<{ x: number; y: number } | null>(null)
  const [fxSwitching, setFxSwitching] = useState(false)
  const prevFxRef = useRef<string | null>(null)
  const localMatchIds = useLiveQuery(async () => new Set(await db.matches.toCollection().primaryKeys()), [], new Set<string>())
  const extra = older.id === id ? older : { id, items: [], done: false }
  const items = [...(history?.data ?? []), ...extra.items]
  const allItems = playerGames?.items ?? items
  const allBadges = achievements(allItems.map(toAchievementMatch), id)
  const aura = profileAura(allBadges)
  const allRms = allItems.filter((it) => it.match.winner && it.match.finished_at).map(toRivalryMatch)
  const kudosSummary = summaryFor(id)
  const preStreak = longestWinStreak(allItems, id)
  const maxRivalGames = Math.max(0, ...rivalOverviewList(id, allRms).map((r) => r.games))
  const fxCtx: FxUnlockContext = {
    aura,
    kudosReceived: kudosSummary.total,
    maxRivalMatches: maxRivalGames,
    bestStreak: preStreak,
    seasonChampionCount: seasonTitles,
    earnedBadgeIds: new Set(allBadges.filter((b) => b.earnedAt).map((b) => b.id)),
  }
  const { activeFx, setEquippedFx } = useEquippedFx(id, fxCtx)

  useEffect(() => {
    const nextId = activeFx?.id ?? null
    if (prevFxRef.current !== null && prevFxRef.current !== nextId) {
      setFxSwitching(true)
      const t = window.setTimeout(() => setFxSwitching(false), 220)
      prevFxRef.current = nextId
      return () => window.clearTimeout(t)
    }
    prevFxRef.current = nextId
  }, [activeFx?.id])

  if (local === null || !board || !history) return null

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
  const rms = items.filter((it) => it.match.winner && it.match.finished_at).map(toRivalryMatch)
  const vs = !self && me && me !== id ? rivalrySummary(me, id, rms) : null
  const met = vs && vs.together.games + vs.against.games > 0
  const partners = bestPartners(id, ms)
  const rivalOverview = rivalOverviewList(id, rms).slice(0, 5)
  const highlights = rivalHighlights(id, rms)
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

  const displayTier = activeFx ? activeFx.rarity : aura.tier
  const auraCard = displayTier !== 'none' ? `pk-aura-${displayTier}` : ''
  const winRate = entry && entry.wins + entry.losses > 0 ? entry.wins / (entry.wins + entry.losses) : 0
  const ratingValue = entry?.rating ?? 1000
  const onStreak = streak >= 2
  const milestoneSweep = streak >= 3 || ratingValue >= 1100

  return (
    <div>
      <div
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button,a')) return
          const r = e.currentTarget.getBoundingClientRect()
          setFxBurst((b) => ({ x: e.clientX - r.left, y: e.clientY - r.top, seq: (b?.seq ?? 0) + 1 }))
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse') return
          const r = e.currentTarget.getBoundingClientRect()
          setFxPointer({ x: (e.clientX - r.left) / Math.max(1, r.width), y: (e.clientY - r.top) / Math.max(1, r.height) })
        }}
        onPointerLeave={() => setFxPointer(null)}
      >
      <Card
        data-aura={displayTier}
        className={`pk-stage-item relative flex items-center gap-4 overflow-hidden p-4 ${auraCard} ${activeFx ? 'pk-vfx-stage' : ''} ${onStreak ? 'pk-victory-pulse' : ''} ${milestoneSweep ? 'pk-rally-sweep' : ''}`}
      >
        {activeFx && (
          <>
            <ParticleOverlay
              id={activeFx.id}
              burst={fxBurst}
              pointer={fxPointer}
              className={`transition-opacity duration-200 ${fxSwitching ? 'opacity-0' : 'opacity-100'}`}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-stage-deep/72 via-stage-deep/28 to-transparent"
            />
          </>
        )}
        <AvatarWithRing avatar={who.avatar} winRate={winRate} />
        <div className="relative z-10 min-w-0 flex-1">
          {self && <p className="truncate text-[1.25rem] font-semibold">{who.display_name}</p>}
          <p className={`text-[0.8125rem] font-semibold ${activeFx ? 'text-stage-text/75' : 'text-muted'}`}>
            {entry ? `#${entryIndex + 1} overall · ` : 'Not ranked yet · '}PickleRank
            {aura.label ? ` · Lvl ${aura.level} ${aura.label}` : ''}
          </p>
          <RankReveal value={ratingValue} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <ChampionBadge playerId={id} />
            {self && (
              <Button variant="primary" size="md" onClick={() => setFxOpen(true)}>
                Visual FX
              </Button>
            )}
            <Button
              variant="quiet"
              size="md"
              icon={Share2}
              className={activeFx ? '!bg-stage-text/15 !text-stage-text hover:!bg-stage-text/25' : undefined}
              onClick={() =>
                setShareCard(
                  buildPlayerProfileCard({
                    playerName: who.display_name,
                    avatar: who.avatar,
                    rating: ratingValue,
                    rank: entry ? entryIndex + 1 : null,
                    wins: entry?.wins ?? 0,
                    losses: entry?.losses ?? 0,
                    level: aura.level,
                    auraLabel: aura.label,
                    titles: tournamentTitles + seasonTitles,
                    topKudos: kudosSummary.byTag.slice(0, 3).map((k) => ({ label: k.tag.label, count: k.count })),
                    auraTier: displayTier !== 'none' ? displayTier : undefined,
                    fxId: activeFx?.id,
                  }),
                )
              }
            >
              Share card
            </Button>
          </div>
        </div>
      </Card>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        <Tile label="W–L" value={entry ? `${entry.wins}–${entry.losses}` : '0–0'} />
        <Tile label="Win rate" value={entry && entry.wins + entry.losses ? `${Math.round((entry.wins / (entry.wins + entry.losses)) * 100)}%` : '—'} />
        <Tile label="Streak" value={streak ? `${streak > 0 ? 'W' : 'L'}${Math.abs(streak)}` : '—'} />
      </dl>
      {entry && entry.form.length > 0 && (
        <p className="mt-3 flex items-center gap-2 text-[0.8125rem] text-muted">Form <FormStrip form={[...entry.form].reverse() as Result[]} /></p>
      )}

      <nav
        aria-label="Profile sections"
        className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] z-10 mt-4 flex gap-1.5 overflow-x-auto rounded-full border border-line/70 bg-page/90 p-1 backdrop-blur-md [scrollbar-width:none]"
      >
        {(
          [
            ['me-overview', 'Overview'],
            ['me-stats', 'Stats'],
            ['me-games', 'Games'],
            ...(showSettingsJump ? ([['me-settings', 'Settings']] as const) : []),
          ] as const
        ).map(([targetId, label]) => (
          <button
            key={targetId}
            type="button"
            onClick={() => document.getElementById(targetId)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })}
            className="pressable min-h-11 flex-1 shrink-0 rounded-full px-3.5 text-sm font-semibold text-muted transition-colors hover:bg-raised hover:text-text"
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="lg:mt-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div id="me-overview" className="min-w-0 scroll-mt-32 lg:col-span-7">
          {met && vs && (
            <div className="mt-4 lg:mt-0">
              <RivalryPanel
                tone="ball"
                meName="You"
                themName={who.display_name}
                summary={vs}
                incomplete={!!history.stale}
                onShare={() =>
                  setShareCard(
                    buildHeadToHeadCard({
                      playerA: board.data?.find((e) => e.player.id === me)?.player.display_name ?? 'You',
                      playerB: who.display_name,
                      winsA: vs.against.wins,
                      winsB: vs.against.losses,
                      label: vs.label,
                      auraTier: displayTier !== 'none' ? displayTier : undefined,
                      fxId: activeFx?.id,
                    }),
                  )
                }
              />
            </div>
          )}

          <Achievements playerId={id} playerName={who.display_name} />
          <ProfileKudos playerId={id} />

          <section id="me-games" className="mt-5 scroll-mt-32">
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
            duo={partners.length > 0}
            rows={partners.slice(0, self ? 1 : undefined).map((p) => ({ id: p.partnerId, wins: p.wins, losses: p.losses }))} names={names} />
          <RivalsSection
            title={self ? 'Rival' : 'Rivals'}
            rows={rivalOverview.slice(0, self ? 1 : undefined)}
            highlights={self ? undefined : highlights}
            names={names}
            incomplete={!!history.stale}
          />
        </div>

        <div id="me-stats" className="min-w-0 scroll-mt-32 lg:col-span-5">
          <PlayerStats playerId={id} name={who.display_name} />

          <section className="mt-5">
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
        </div>
      </div>
      <ShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
      <ParticleFxSheet
        open={fxOpen}
        onClose={() => setFxOpen(false)}
        aura={aura}
        ctx={{
          ...fxCtx,
          bestStreak: Math.max(fxCtx.bestStreak, streak > 0 ? streak : 0),
        }}
        previewPlayer={{
          display_name: who.display_name,
          avatar: who.avatar,
          rating: entry?.rating ?? 1000,
        }}
        activeFxId={activeFx?.id ?? null}
        onEquip={(fx) => setEquippedFx(fx)}
      />
    </div>
  )
}

function RivalsSection({
  title,
  rows,
  highlights,
  names,
  incomplete,
}: {
  title: string
  rows: ReturnType<typeof rivalOverviewList>
  highlights?: ReturnType<typeof rivalHighlights>
  names: Map<string, Who>
  incomplete: boolean
}) {
  const badges = highlights
    ? [
        highlights.mostPlayed && { label: 'Most played', r: highlights.mostPlayed },
        highlights.closest && highlights.closest.opponentId !== highlights.mostPlayed?.opponentId && { label: 'Closest', r: highlights.closest },
        highlights.mostWins &&
          highlights.mostWins.opponentId !== highlights.mostPlayed?.opponentId &&
          highlights.mostWins.opponentId !== highlights.closest?.opponentId && { label: 'Most wins', r: highlights.mostWins },
      ].filter((x): x is { label: string; r: NonNullable<typeof highlights.mostPlayed> } => !!x)
    : []
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[0.9375rem] font-semibold">{title}</h2>
      {badges.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {badges.map(({ label, r }) => (
            <li key={label} className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-muted shadow-[var(--pk-shadow)]">
              {label}: <span className="text-text">{names.get(r.opponentId)?.display_name ?? '?'}</span> ({r.wins}–{r.losses})
            </li>
          ))}
        </ul>
      )}
      {rows.length === 0 ? (
        <p className="text-[0.9375rem] text-muted">No opponents yet.</p>
      ) : (
        <List>
          {rows.map((r) => (
            <ListRow
              key={r.opponentId}
              to={`/players/${r.opponentId}`}
              leading={<Avatar avatar={names.get(r.opponentId)?.avatar ?? '?'} size="sm" />}
              title={names.get(r.opponentId)?.display_name ?? '?'}
              trailing={
                <span className="numeric text-[0.9375rem] font-semibold text-muted">
                  {r.wins}–{r.losses} · {Math.round(r.winRate * 100)}%
                </span>
              }
            />
          ))}
        </List>
      )}
      {incomplete && rows.length > 0 && (
        <p className="mt-2 text-xs text-muted">Based on loaded matches. Connect to see all rivals.</p>
      )}
    </section>
  )
}

function PeopleList({ title, empty, rows, names, duo = false }: { title: string; empty: string; rows: { id: string; wins: number; losses: number }[]; names: Map<string, Who>; duo?: boolean }) {
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
        {duo && (
          <span aria-hidden="true" className="relative inline-flex h-4 w-7 items-center">
            <span className="absolute right-1 left-1 h-0.5 bg-ball/35" />
            <span className="pk-duo-orb-a absolute left-0.5 size-2 rounded-full bg-ball" />
            <span className="pk-duo-orb-b absolute right-0.5 size-2 rounded-full bg-win" />
          </span>
        )}
      </div>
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

/** Avatar Entrance: expanding SVG win-rate ring around the player avatar. */
function AvatarWithRing({ avatar, winRate }: { avatar: string; winRate: number }) {
  const circ = 2 * Math.PI * 34
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const offset = circ * (1 - (drawn ? Math.max(0.06, Math.min(1, winRate)) : 0))
  return (
    <span className="relative z-10 grid size-[4.75rem] shrink-0 place-items-center">
      <svg viewBox="0 0 76 76" className="pointer-events-none absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="38" cy="38" r="34" fill="none" stroke="var(--pk-line)" strokeWidth="3" />
        {winRate > 0 && (
          <circle
            cx="38"
            cy="38"
            r="34"
            fill="none"
            stroke="var(--color-ball)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-1000 ease-snap"
          />
        )}
      </svg>
      <Avatar avatar={avatar} size="lg" />
    </span>
  )
}

/** Rank Reveal: smooth numeric count-up when opening a profile (instant under reduced motion). */
function RankReveal({ value }: { value: number }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduced =
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      el.textContent = String(value)
      return
    }
    const from = Math.max(800, value - 64)
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 720)
      const eased = 1 - (1 - p) ** 4
      el.textContent = String(Math.round(from + (value - from) * eased))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return (
    <p ref={ref} className="numeric mt-0.5 text-[2.5rem] leading-none font-semibold" aria-label={`PickleRank ${value}`}>
      {value}
    </p>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="pk-card-hover rounded-[1.375rem] bg-surface p-3 shadow-[var(--pk-shadow)]">
      <dt className="text-[0.8125rem] font-semibold text-muted">{label}</dt>
      <dd className="numeric mt-1 text-[1.5rem] leading-none font-semibold">{value}</dd>
    </div>
  )
}
