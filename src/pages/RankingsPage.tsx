import { Link, useSearchParams } from 'react-router-dom'
import { FindGroupCard, useMyGroups } from '../app/groups'
import { useGroupLeague } from '../app/league'
import { timeAgo, useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { PlayerOverview } from '../components/PlayerOverview'
import { useWide } from '../lib/useWide'
import type { ReactNode } from 'react'
import { Chip, FormStrip, PageHeader, Tabs } from '../ui'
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
        {groupId ? <GroupBoard groupId={groupId} pick={pick} wide={wide} /> : <OverallBoard pick={pick} wide={wide} />}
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
      <p className="mt-4 flex justify-between text-sm font-semibold text-muted">
        <span>{rows.length} ranked</span>
        {cached.stale && cached.updatedAt && <span>Updated {timeAgo(cached.updatedAt)}</span>}
      </p>
      {rows.length === 0 ? <NoOneYet /> : (
        <ol className="mt-2 flex flex-col gap-2">
          {rows.map((r, i) => (
            <RankRow key={r.player.id} rank={i + 1} player={r.player} rating={r.rating} wins={r.wins} losses={r.losses}
              form={[...r.form].reverse() as Result[]} me={r.player.id === playerId} to={pick.link(r.player.id)} current={wide && r.player.id === (pick.selected ?? rows[0]?.player.id)} />
          ))}
        </ol>
      )}
    </WithPlayer>
  )
}

export function GroupBoard({ groupId, pick, wide = false }: { groupId: string; pick?: BoardPick; wide?: boolean }) {
  const data = useGroupLeague(groupId)
  const { playerId } = useSession()
  if (!data) return null
  const { league, unranked } = data
  const top = league.ranked[0]?.player.id
  return (
    <WithPlayer wide={wide && !!pick} pick={pick ?? { selected: null, link: (p) => `/players/${p}` }} people={league.ranked.map((r) => r.player)}>
      <p className="mt-4 text-sm font-semibold text-muted">{league.ranked.length} ranked</p>
      {league.ranked.length === 0 ? <NoOneYet /> : (
        <ol className="mt-2 flex flex-col gap-2">
          {league.ranked.map(({ player, rating, record }, i) => (
            <RankRow key={player.id} rank={i + 1} player={player} rating={rating} wins={record.wins} losses={record.losses}
              form={record.form} me={player.id === playerId} to={pick?.link(player.id)} current={wide && player.id === (pick?.selected ?? top)} />
          ))}
        </ol>
      )}
      {unranked.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Not ranked yet</h2>
          <ul className="flex flex-wrap gap-2">
            {unranked.map((p) => (
              <li key={p.id}>
                <Link to={`/players/${p.id}`} className="flex items-center gap-2 rounded-full bg-surface py-1 pr-4 pl-1 text-sm font-bold hover:bg-raised">
                  <Avatar avatar={p.avatar} size="sm" /> {p.display_name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </WithPlayer>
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

export function RankRow({ rank, player, rating, wins, losses, form, me, to, current }: {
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
}) {
  const top = rank === 1
  return (
    <li>
      <Link
        to={to ?? `/players/${player.id}`}
        replace={!!to?.startsWith('?')}
        aria-current={current ? 'page' : undefined}
        viewTransition
        className={`grid min-h-15 grid-cols-[1.75rem_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-4 py-2.5 ${top ? 'bg-ball text-ink' : me ? 'bg-surface ring-2 ring-accent' : current ? 'bg-raised' : 'bg-surface hover:bg-raised'} ${current && (top || me) ? 'outline-2 outline-offset-2 outline-text' : ''}`}
      >
        <span className="numeric text-[1.25rem] font-semibold">{rank}</span>
        <Avatar avatar={player.avatar} />
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold">{player.display_name}</span>
            {me && <Chip tone="neutral">You</Chip>}
          </span>
          <span className="mt-0.5 flex items-center gap-2 whitespace-nowrap" data-rank-meta>
            <span className={`numeric text-[0.8125rem] ${top ? 'opacity-70' : 'text-muted'}`}>{wins}–{losses}</span>
            <FormStrip form={form} />
          </span>
        </span>
        <span className="numeric text-[1.75rem] leading-none font-semibold" aria-label={`PickleRank ${rating}`}>{rating}</span>
      </Link>
    </li>
  )
}
