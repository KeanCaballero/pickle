import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router-dom'
import { FindGroupCard, useMyGroups } from '../app/groups'
import { useGroupLeague, useGroupSeasons, type League } from '../app/league'
import { timeAgo, useOverall } from '../app/overallHooks'
import { usePlayersFxProfiles } from '../app/particleFx'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { ParticleOverlay } from '../components/ParticleOverlay'
import { PlayerOverview } from '../components/PlayerOverview'
import { LazyShareCardSheet } from '../components/lazySheets'
import type { BadgeRarity } from '../domain/achievements'
import { defaultRankBannerFx, type ParticleFxId } from '../domain/particleFx'
import { useWide } from '../lib/useWide'
import { useState, type ReactNode } from 'react'
import { Crown, Share2 } from 'lucide-react'
import { CHAMPION_MIN_MATCHES, seasonLabel, seasonRange } from '../domain/seasons'
import { buildSeasonChampionCard, type ShareCardPayload } from '../domain/shareCard'
import { Button, FormStrip, PageHeader, Tabs } from '../ui'
import { db } from '../db/schema'
import type { PlayerRow } from '../db/schema'
import type { Result } from '../domain/stats'

/** Overall (everyone who uses the app) or one of my groups, picked by ?group=. */
export function RankingsPage() {
  const groups = useMyGroups()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('group')
  const groupId = groups?.some((g) => g.id === wanted) ? wanted! : null
  const wide = useWide()
  // Tablets show the picked player beside the list (?player=); phones open their page.
  const pick: BoardPick = wide
    ? { selected: params.get('player'), link: (pid) => `?${new URLSearchParams({ ...(groupId ? { group: groupId } : {}), player: pid })}` }
    : { selected: null, link: (pid) => `/players/${pid}` }

  return (
    <div>
      <PageHeader title="Rankings" />
      <Tabs label="Rankings" idPrefix="rank" value={groupId ?? 'overall'}
        onChange={(t) => setParams(t === 'overall' ? {} : { group: t }, { replace: true })}
        tabs={[{ id: 'overall', label: 'Overall' }, ...(groups ?? []).map((g) => ({ id: g.id, label: g.name }))]} />
      <div role="tabpanel" id={`rank-panel-${groupId ?? 'overall'}`} aria-labelledby={`rank-${groupId ?? 'overall'}`}>
        <div key={groupId ?? 'overall'} className="pk-stage-item">
          {groupId ? <GroupBoard key={groupId} groupId={groupId} pick={pick} wide={wide} /> : <OverallBoard pick={pick} wide={wide} />}
        </div>
      </div>
      <FindGroupCard reason="Join or start a group to play and get ranked." />
    </div>
  )
}

type BoardPick = { selected: string | null; link: (playerId: string) => string }

/** Tablet: the board on the left, the picked (or top) player's profile on the right. */
function WithPlayer({ wide, pick, people, children }: { wide: boolean; pick: BoardPick; people: { id: string; display_name: string }[]; children: ReactNode }) {
  const { playerId } = useSession()
  if (!wide || people.length === 0) return <>{children}</>
  const p = people.find((x) => x.id === pick.selected) ?? people[0]!
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-start gap-6">
      <div className="min-w-0">{children}</div>
      <section aria-label="Player" className="min-w-0">
        <h2 className="mt-4 text-xl font-semibold">{p.display_name}</h2>
        <PlayerOverview key={p.id} playerId={p.id} self={p.id === playerId} />
      </section>
    </div>
  )
}

function OverallBoard({ pick, wide }: { pick: BoardPick; wide: boolean }) {
  const cached = useOverall()
  const { playerId } = useSession()
  const fxProfiles = usePlayersFxProfiles((cached?.data ?? []).map((r) => r.player.id), 10)
  if (!cached) return null
  if (!cached.data) {
    return (
      <div className="mt-6 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
        <p className="font-semibold">Connect to see overall rankings.</p>
        <p className="mt-1 text-sm text-muted">Your groups' rankings work offline.</p>
      </div>
    )
  }
  const rows = cached.data
  return (
    <WithPlayer wide={wide} pick={pick} people={rows.map((r) => r.player)}>
      <p className="mt-4 text-[0.8125rem] text-muted">All-time PickleRank across every group.</p>
      <p className="mt-1 flex justify-between text-sm font-semibold text-muted">
        <span>{rows.length} ranked</span>
        {cached.stale && cached.updatedAt && <span>Updated {timeAgo(cached.updatedAt)}</span>}
      </p>
      {rows.length === 0 ? <NoOneYet /> : (
        <ol className="mt-2 flex flex-col gap-2.5">
          {rows.map((r, i) => {
            const fx = fxProfiles.get(r.player.id)
            const fallback = i < TOP_VFX_LIMIT && !fx?.explicitNone && !fx?.fxId ? defaultRankBannerFx(r.wins, r.losses) : null
            return (
              <RankRow key={r.player.id} rank={i + 1} player={r.player} rating={r.rating} wins={r.wins} losses={r.losses}
                form={[...r.form].reverse() as Result[]} me={r.player.id === playerId} to={pick.link(r.player.id)}
                fxId={fx?.explicitNone ? null : (fx?.fxId ?? fallback?.fxId ?? null)}
                fxRarity={fx?.explicitNone ? null : (fx?.rarity ?? fallback?.rarity ?? null)}
                current={wide && r.player.id === (pick.selected ?? rows[0]?.player.id)} />
            )
          })}
        </ol>
      )}
    </WithPlayer>
  )
}

/** A group's board: this season by default, all time, or a past season with its champion. */
export function GroupBoard({ groupId, pick, wide = false }: { groupId: string; pick?: BoardPick; wide?: boolean }) {
  const group = useLiveQuery(() => db.groups.get(groupId), [groupId])
  const all = useGroupLeague(groupId)
  const seasons = useGroupSeasons(groupId)
  const [choice, setChoice] = useState<string>('current')
  const { playerId } = useSession()
  const fxProfiles = usePlayersFxProfiles((all?.league.ranked ?? []).map((r) => r.player.id), 10)
  if (!all || !seasons) return null
  const past = seasons.past.find((s) => s.id === choice)
  const season = choice === 'all' ? 'all' : past ? past.id : 'current'
  const view: { league: League; unranked: PlayerRow[] } =
    season === 'all' ? all.league ? { league: all.league, unranked: all.unranked } : all : past ? { league: past.league, unranked: [] } : seasons.current
  const { league, unranked } = view
  const top = league.ranked[0]?.player.id
  const note =
    season === 'all' ? 'All-time PickleRank in this group.'
    : past ? 'Final standings. Season PickleRank.'
    : 'Season PickleRank. Everyone starts at 1000 each season.'
  return (
    <WithPlayer wide={wide && !!pick} pick={pick ?? { selected: null, link: (p) => `/players/${p}` }} people={league.ranked.map((r) => r.player)}>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <select aria-label="Season" value={season} onChange={(e) => setChoice(e.target.value)}
          className="min-h-11 rounded-full border border-line bg-surface px-4 text-[0.9375rem] font-semibold">
          <option value="current">This season ({seasonLabel(seasons.current.id)})</option>
          <option value="all">All time</option>
          {seasons.past.map((s) => <option key={s.id} value={s.id}>{seasonLabel(s.id)}</option>)}
        </select>
        <p className="text-[0.8125rem] text-muted">{note}</p>
      </div>
      {past && <ChampionCard season={past} groupName={group?.name ?? 'Group'} auraTier={past.champion ? fxProfiles.get(past.champion.player.id)?.rarity ?? undefined : undefined} />}
      {league.ranked.length > 0 && <p className="mt-4 text-sm font-semibold text-muted">{league.ranked.length} ranked</p>}
      {league.ranked.length === 0 ? (season === 'current' ? <NoSeasonYet id={seasons.current.id} /> : <NoOneYet />) : (
        <ol className="mt-2 flex flex-col gap-2.5">
          {league.ranked.map(({ player, rating, record }, i) => {
            const fx = fxProfiles.get(player.id)
            const fallback = i < TOP_VFX_LIMIT && !fx?.explicitNone && !fx?.fxId ? defaultRankBannerFx(record.wins, record.losses) : null
            return (
              <RankRow key={player.id} rank={i + 1} player={player} rating={rating} wins={record.wins} losses={record.losses}
                form={record.form} me={player.id === playerId} to={pick?.link(player.id)}
                fxId={fx?.explicitNone ? null : (fx?.fxId ?? fallback?.fxId ?? null)}
                fxRarity={fx?.explicitNone ? null : (fx?.rarity ?? fallback?.rarity ?? null)}
                current={wide && player.id === (pick?.selected ?? top)} />
            )
          })}
        </ol>
      )}
      {unranked.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Not ranked yet</h2>
          <ul className="flex flex-wrap gap-2">
            {unranked.map((p) => (
              <li key={p.id}>
                <Link to={`/players/${p.id}`} className="pressable flex items-center gap-2 rounded-full bg-surface py-1 pr-4 pl-1 text-sm font-bold hover:bg-raised">
                  <Avatar avatar={p.avatar} size="sm" /> {p.display_name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {seasons.past.length > 0 && (
        <section aria-label="Past seasons" className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Past seasons</h2>
          <ul className="flex flex-col gap-2">
            {seasons.past.map((s) => (
              <li key={s.id}>
                <button type="button" aria-pressed={season === s.id} onClick={() => setChoice(s.id)}
                  className={`pressable flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left ${season === s.id ? 'bg-raised ring-2 ring-accent' : 'bg-surface hover:bg-raised'}`}>
                  <span className="font-semibold">{seasonLabel(s.id)}</span>
                  <span className="ml-auto flex min-w-0 items-center gap-2 text-sm text-muted">
                    {s.champion ? <><Crown aria-hidden className="size-4 shrink-0 text-accent" /><span className="truncate font-semibold text-text">{s.champion.player.display_name}</span></> : 'No champion'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </WithPlayer>
  )
}

function ChampionCard({ season, groupName, auraTier }: { season: { id: string; champion: League['ranked'][number] | null }; groupName: string; auraTier?: BadgeRarity }) {
  const c = season.champion
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  return (
    <section aria-labelledby="season-champion" data-champion className="pk-stage-item mt-4 rounded-[var(--radius-panel)] bg-ball p-4 text-ink">
      <div className="flex items-center justify-between gap-2">
        <h2 id="season-champion" className="flex items-center gap-2 text-sm font-bold"><Crown aria-hidden className="size-4" /> Champion, {seasonLabel(season.id)}</h2>
        {c && (
          <Button
            variant="quiet"
            size="md"
            icon={Share2}
            aria-label="Share season champion"
            onClick={() =>
              setShareCard(
                buildSeasonChampionCard({
                  groupName,
                  seasonName: seasonLabel(season.id),
                  championName: c.player.display_name,
                  rating: c.rating,
                  wins: c.record.wins,
                  losses: c.record.losses,
                  auraTier,
                }),
              )
            }
          >
            Share
          </Button>
        )}
      </div>
      {c ? (
        <div className="mt-2 flex items-center gap-3">
          <Avatar avatar={c.player.avatar} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-xl font-semibold">{c.player.display_name}</p>
            <p className="numeric text-sm opacity-75">{c.record.wins}W {c.record.losses}L, Season PickleRank {c.rating}</p>
          </div>
        </div>
      ) : (
        <p className="mt-1 text-[0.9375rem]">No champion: no one played {CHAMPION_MIN_MATCHES} matches.</p>
      )}
      <LazyShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
    </section>
  )
}

function NoSeasonYet({ id }: { id: string }) {
  return (
    <div className="mt-4 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
      <p className="font-semibold">No matches this season yet.</p>
      <p className="mt-1 text-sm text-muted">It runs {seasonRange(id)}, and everyone starts at 1000.</p>
      <Link to="/play" className="btn btn-light mt-4">Start a match</Link>
    </div>
  )
}

function NoOneYet() {
  return (
    <div className="mt-2 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
      <p className="font-semibold">No one is ranked yet.</p>
      <p className="mt-1 text-sm text-muted">Finish a match and PickleRank starts counting. Everyone begins at 1000.</p>
      <Link to="/play" className="btn btn-light mt-4">Start a match</Link>
    </div>
  )
}

const TOP_VFX_LIMIT = 10

export function RankRow({ rank, player, rating, wins, losses, form, me, to, current, fxId, fxRarity }: {
  rank: number
  player: Pick<PlayerRow, 'id' | 'display_name' | 'avatar'>
  rating: number
  wins: number
  losses: number
  form: Result[]
  me: boolean
  /** Where the row goes (default: the player's page). */
  to?: string
  /** Shown beside the list on tablets. */
  current?: boolean
  fxId?: ParticleFxId | null
  fxRarity?: BadgeRarity | null
}) {
  const top = rank === 1
  const allowVfx = rank <= TOP_VFX_LIMIT
  const showVfx = allowVfx && !!fxId
  const auraTier: BadgeRarity | null = allowVfx ? (fxRarity ?? (top ? 'mythic' : null)) : null
  const surfaceClass = showVfx
    ? `bg-stage text-stage-text ${auraTier ? `pk-aura-${auraTier}` : ''}`
    : top
      ? `bg-surface text-text ${auraTier ? `pk-aura-${auraTier}` : 'ring-2 ring-accent'}`
      : auraTier
        ? `bg-surface text-text pk-aura-${auraTier}`
        : me
          ? 'bg-surface ring-2 ring-accent'
          : current
            ? 'bg-raised'
            : 'bg-surface hover:bg-raised'

  return (
    <li>
      <Link
        to={to ?? `/players/${player.id}`}
        replace={!!to?.startsWith('?')}
        aria-current={current ? 'page' : undefined}
        viewTransition
        data-rank-vfx={showVfx ? fxId : undefined}
        data-rank-aura={!showVfx && auraTier ? auraTier : undefined}
        className={`pk-row-interactive pk-card-hover relative grid min-h-16 grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-3 overflow-hidden rounded-2xl px-4 py-2.5 ${surfaceClass} ${showVfx ? 'pk-vfx-stage' : ''} ${current ? 'outline-2 outline-offset-2 outline-accent' : ''}`}
      >
        {showVfx && (
          <>
            <ParticleOverlay id={fxId} mini className="opacity-95" />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-stage-deep/82 via-stage-deep/48 to-stage-deep/74"
            />
          </>
        )}
        <span className="relative z-10 flex flex-col items-center justify-center leading-none">
          {top ? (
            <span aria-label="Rank 1 champion" className="inline-flex flex-col items-center gap-0.5 text-amber-400">
              <Crown className="size-4 fill-amber-400/25" aria-hidden />
              <span className="numeric text-xs font-extrabold">1</span>
            </span>
          ) : (
            <span className={`numeric text-[1.25rem] font-semibold ${showVfx ? 'text-stage-text/85' : ''}`}>{rank}</span>
          )}
        </span>
        <span className={`relative z-10 inline-flex ${fxRarity ? `pk-ring-${fxRarity}` : top ? 'pk-ring-mythic' : ''}`}>
          <Avatar avatar={player.avatar} />
        </span>
        <span className="relative z-10 min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            <span className={`truncate font-semibold ${showVfx ? 'text-stage-text' : ''}`}>{player.display_name}</span>
            {me && (
              <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold ${showVfx ? 'bg-stage-text/15 text-stage-text' : 'bg-raised text-muted'}`}>
                You
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-2 whitespace-nowrap" data-rank-meta>
            <span className={`numeric text-[0.8125rem] ${showVfx ? 'text-stage-text/75' : 'text-muted'}`}>{wins}–{losses}</span>
            <FormStrip form={form} />
          </span>
        </span>
        <span
          className={`numeric relative z-10 text-[1.75rem] leading-none font-semibold ${showVfx ? 'text-stage-text drop-shadow-[var(--pk-shadow-stage)]' : ''}`}
          aria-label={`PickleRank ${rating}`}
        >
          {rating}
        </span>
      </Link>
    </li>
  )
}
